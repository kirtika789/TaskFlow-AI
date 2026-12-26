# Architecture

Items marked _(planned)_ are decided but not built yet.

## Overview

```
Browser (React) --/api--> Express --Prisma--> PostgreSQL   (source of truth)
                             |------ioredis--> Redis        (optional)
                             '------HTTPS----> Gemini       (optional)
```

One npm-workspaces repository: `client/` (React), `server/` (Express and Prisma) and `docs/`.

## Request flow

1. The browser calls `/api/...` on its own origin. Vite proxies this in development; the frontend host will rewrite it in production _(planned)_.
2. Express applies security headers, CORS, JSON parsing and rate limiting.
3. Middleware checks the session and team membership, routes validate input with Zod, and services apply role rules and use Prisma.
4. Success returns `{ "data": ... }`. Failure returns `{ "error": { code, message, details? } }` from one central handler, which never exposes internal errors.

## Key decisions

| Decision                                    | Reason                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| JWT in an httpOnly cookie                   | JavaScript cannot read it. The same-origin rewrite keeps it a first-party cookie even though the hosts differ. |
| `User.tokenVersion`                         | Lets the server revoke issued tokens, for example after a password change.                                     |
| Short-lived socket token _(planned)_        | Sockets connect directly to the API host, where the cookie is not sent.                                        |
| Redis is optional                           | The client fails fast and reconnects in the background. PostgreSQL holds all durable data.                     |
| Scheduled job instead of BullMQ _(planned)_ | BullMQ's background polling would consume a free Redis quota. Reminders need only a periodic scan.             |
| Prisma pinned to 7.10.1                     | When chosen, `prisma` 8 had no matching stable `@prisma/client` 8.                                             |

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

## AI task breakdown

1. The backend sends the idea to Gemini with a JSON Schema and asks for a structured answer. The key stays on the server.
2. If `GEMINI_MODEL` is overloaded, rate limited or too slow, `GEMINI_FALLBACK_MODEL` is tried once. The model that answered is recorded and shown.
3. The answer is checked against the same schema, trimmed, and given our own task keys. Anything that does not fit is an error, never a partial plan.
4. The result, or the failure, is saved in `AIHistory`.
5. The user edits, approves or rejects each suggestion. Every suggestion starts undecided.
6. Approved tasks are created in one transaction. A row lock and `addedKeys` prevent duplicates.

Tasks have no phase or dependency fields yet, so both are written into the task description.

## Access rules

`server/src/services/access.js` is the only place that decides who can open or manage a project. List queries use the same rules as a database filter.

## Redis usage

- **Now:** rate-limit counters (`rl:<name>:<ip>`), falling back to process memory.
- **Planned:** dashboard cache with invalidation, and the Socket.IO adapter.
