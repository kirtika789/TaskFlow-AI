# Architecture

## Overview

```
Browser (React) --/api and /socket.io--> Express and Socket.IO --Prisma--> PostgreSQL   (source of truth)
                             |------ioredis--> Redis        (optional)
                             '------HTTPS----> Gemini       (optional)
```

One npm-workspaces repository: `client/` (React), `server/` (Express and Prisma) and `docs/`.

## Request flow

1. The browser calls `/api/...` on its own origin. Vite proxies this in development; Vercel rewrites it in production.
2. Express applies security headers, CORS, JSON parsing and rate limiting.
3. Middleware checks the session and team membership, routes validate input with Zod, and services apply role rules and use Prisma.
4. Success returns `{ "data": ... }`. Failure returns `{ "error": { code, message, details? } }` from one central handler, which never exposes internal errors.

## Key decisions

| Decision                        | Reason                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| JWT in an httpOnly cookie       | JavaScript cannot read it. The same-origin rewrite keeps it a first-party cookie even though the hosts differ. |
| `User.tokenVersion`             | Lets the server revoke issued tokens, for example after a password change.                                     |
| Short-lived socket token        | Sockets connect directly to the API host, where the cookie is not sent.                                        |
| Redis is optional               | The client fails fast and reconnects in the background. PostgreSQL holds all durable data.                     |
| Scheduled job instead of BullMQ | BullMQ's background polling would consume a free Redis quota. Reminders need only a periodic scan.             |
| Prisma pinned to 7.10.1         | When chosen, `prisma` 8 had no matching stable `@prisma/client` 8.                                             |

## Security

- Role rules live in `server/src/lib/permissions.js`. The frontend copy only hides controls.
- Passwords use bcrypt with cost 12. Unknown accounts take the same path, so timing does not reveal them.
- Each request reloads the user and compares `tokenVersion`, so a password change ends other sessions immediately.
- SameSite=Lax cookies plus an Origin check protect against cross-site requests.
- Invitation tokens are 256-bit random values stored as SHA-256 hashes. They sit after `#` in the link and in request bodies, so they stay out of server logs.

**Known limits:** email addresses are not verified, so an invitation relies on the link staying private. Signing out clears the cookie but does not revoke a copied token.

## Data model

`Team -> Project -> Task -> Subtask / Comment` is the ownership chain, and deletion cascades down it. `TeamMember` and `ProjectMember` join users to teams and projects, each with a unique pair constraint.

- Deleting a user keeps their tasks, comments and activity, with the author set to null.
- A user who owns a team cannot be deleted until ownership is transferred.
- Activity and notifications survive task deletion, with the task reference set to null.

Fields added to the original specification:

| Field                          | Purpose                                                       |
| ------------------------------ | ------------------------------------------------------------- |
| `Task.startDate`               | Required by the task features but missing from the model list |
| `Task.completedAt`             | Weekly productivity trends                                    |
| `Notification.dedupeKey`       | A unique key that stops duplicate deadline reminders          |
| `User.tokenVersion`            | Token revocation                                              |
| `AIHistory.model`, `errorCode` | Which model answered, or why it failed                        |
| `AIHistory.addedKeys`          | Stops a suggestion being added twice                          |

## Board ordering

`Task.position` is fractional. A moved card gets the midpoint between its new neighbours, so a move normally updates one row. When repeated inserts leave no room, the column is renumbered.

Creating, editing and moving tasks takes a row lock on the project first. Simultaneous moves in one project run one after another, and other projects are unaffected. The browser moves the card immediately, then reloads the saved order, which also puts the card back if saving failed.

## Files

Files are stored in PostgreSQL, so no other service is needed. `AttachmentContent` holds the bytes apart from `Attachment`, so task lists never load them. Size limits are checked under the project lock. The total limit keeps files from filling the free database; simultaneous uploads in different projects can pass it by a few megabytes. HTML and SVG are refused because they can run scripts.

## Demo

`POST /api/auth/demo` signs every visitor in to one shared guest account with sample projects (`server/src/services/demo.js`). It is built again only when someone opens the demo and the last one is over a day old, so visits cost almost no database work and the dates stay close to today. A PostgreSQL advisory lock keeps two first visitors from building two. Demo accounts are recognised by their address under `demo.taskflow.invalid`, which cannot be registered. Expired ones are deleted at startup and every hour.

Visitors can edit and move tasks, and others see those changes until the next reset. Deleting, team changes, invitations and profile changes are refused (`isRefusedInDemo`), so nobody can empty the demo or connect it to real accounts. Files are refused too, and all visitors together may use the AI 3 times an hour.

## Sleeping server

Render's free server sleeps after 15 idle minutes, and answers with its own 502 page while starting. `whenAwake` (`client/src/api/client.js`) repeats the session check, sign-in, demo and invitation preview for up to 90 seconds. Other requests are not repeated, because sending a change twice could save it twice.

## Calendar link

Calendar apps cannot sign in, so the address contains a random secret. Only its hash is stored (`User.calendarTokenHash`), as for invitations. Each request checks what the person can open at that moment. Google often updates only once or twice a day, and the first request after Render has slept may fail; calendar apps try again later.

## Board columns

Every `BoardColumn` belongs to one of the five statuses, so analytics, dependencies, reminders and AI need to know only the status. A project without rows uses the standard columns. `resolveColumn` picks the column under the project lock whenever a status changes. Removing a column sets `Task.columnId` to null, and `saveColumns` then moves those tasks to the first column of the same status.

## Weekly reports

`server/src/services/reports.js` counts the numbers itself and gives Gemini only those counts, the project's name and task titles with priorities and deadlines. People's names are not sent. Reports are saved in `WeeklyReport` only if the answer is valid.

## Task dependencies

`TaskDependency` links two tasks of one project. Adding a link takes the project lock and searches the existing links, so even simultaneous requests cannot form a circle. `assertReady` runs under the same lock before a status changes. Deleting a task removes its links.

## AI task breakdown

1. The backend sends the idea to Gemini with a JSON Schema and asks for a structured answer. The key stays on the server.
2. If `GEMINI_MODEL` is overloaded, rate limited or too slow, `GEMINI_FALLBACK_MODEL` is tried once. The model that answered is recorded and shown.
3. The answer is checked against the same schema, trimmed, and given our own task keys. Anything that does not fit is an error, never a partial plan.
4. The result, or the failure, is saved in `AIHistory`.
5. The user edits, approves or rejects each suggestion. Every suggestion starts undecided.
6. Approved tasks are created in one transaction. A row lock and `addedKeys` prevent duplicates.

Tasks approved together are linked as real dependencies. The phase, and dependencies on suggestions approved at another time, are written into the task description.

## Access rules

`server/src/services/access.js` is the only place that decides who can open or manage a project. List queries use the same rules as a database filter.

## Live updates

1. `changeProject` in `server/src/services/events.js` runs a change, its activity entry and its notifications in one transaction.
2. After the commit it clears the cached counts and emits `project:changed` to the project's room. The event says what changed, not its content. Open pages fetch the new data through the normal API and its permission checks.
3. It also sends `work:changed` to the own room of everyone who can open the project (`listViewerIds`). Dashboard, Analytics, Calendar, My Projects and My Tasks reload on it, at most every two seconds (`useWorkChanges`).
4. Saved notifications go to each recipient's own room, so they appear on any page.

**Teams.** Changes to a team, its members, invitations or list of projects send `team:changed` to each member's own room, through `announceTeam`.

**Access.** A socket signs in with a 60-second token from `GET /api/auth/socket-token` and checks `tokenVersion`. It joins one project room at a time, after `getProjectAccess` allows it, and the check runs again after joining. Removing someone, lowering their role or deleting the project empties the room at once. Changing the password disconnects that person's sockets.

**Reconnecting.** A page rejoins its room and reloads after every connection, so changes missed while offline appear. The tab that made a change sends `X-Socket-Id` and is not told about it.

**Editing together.** Forms save only the fields a person changed. Teammates' changes fill the fields they have not touched (`client/src/hooks/useStoredForm.js`).

## Notifications and reminders

| Event                                      | Who is told                 |
| ------------------------------------------ | --------------------------- |
| Task assigned                              | New assignee                |
| Comment                                    | Assignee                    |
| Task completed                             | Creator and assignee        |
| Project status or deadline changed         | Project members             |
| Added to a project, or the project deleted | That person, or its members |
| Due today or tomorrow, or overdue          | Assignee                    |

People are never told about their own actions, and only people who can still open the project are told. Tasks added from an AI plan do not notify anyone.

Reminders run at startup and every 15 minutes in `server/src/services/reminders.js`. A unique `dedupeKey` (kind, task, due date, assignee) means each is sent once, even with several servers. A day starts by the assignee's own `User.timeZone`, or `APP_TIMEZONE` if none is saved. Analytics use `APP_TIMEZONE` for everyone, because their results are cached per project.

## Analytics

`server/src/services/analytics.js` counts tasks per project in PostgreSQL, caches each project's counts, then adds up only the projects the person can open. One cache entry serves everyone without showing anyone more than they may see.

- Weeks start on Monday in `APP_TIMEZONE`. Completed weeks use `Task.completedAt`, which is cleared if a task is reopened.
- Completed work is credited to whoever moved the task to Done (`Task.completedBy`), or to the assignee when that is unknown.
- Chart colours were checked for colour blindness and contrast. Every chart can be shown as a table.

## Times

Database connections run in UTC (`server/src/lib/prisma.js`). Prisma's adapter sends times without an offset, so any other connection time zone stores the wrong moment. `server/tests/time.test.js` guards this.

## Redis usage

| Use                                                                                    | When Redis is down                           |
| -------------------------------------------------------------------------------------- | -------------------------------------------- |
| Rate-limit counters (`rl:<name>:<person or address>`)                                  | Counted in process memory                    |
| Task counts and analytics per project (`cache:task-counts:...`, `cache:analytics:...`) | Counted in PostgreSQL                        |
| Socket.IO adapter, for several server instances                                        | Each instance still reaches its own visitors |

Cached counts last 60 seconds and are replaced after every project change. Each value is stored under a version that changes on invalidation, so a slow reader cannot restore old data.
