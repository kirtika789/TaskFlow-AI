# API

Base path: `/api`. Request and response bodies are JSON.

## Conventions

Success: `{ "data": ... }`

Failure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are invalid",
    "details": [{ "field": "email", "message": "..." }]
  }
}
```

| Status | Codes                                             |
| ------ | ------------------------------------------------- |
| 400    | `BAD_REQUEST`, `VALIDATION_ERROR`, `INVALID_JSON` |
| 401    | `UNAUTHORIZED`                                    |
| 403    | `FORBIDDEN`                                       |
| 404    | `NOT_FOUND`                                       |
| 409    | `CONFLICT`                                        |
| 413    | `PAYLOAD_TOO_LARGE`                               |
| 429    | `RATE_LIMITED`                                    |
| 500    | `INTERNAL_ERROR`                                  |

All routes except health are limited to 300 requests per minute per signed-in person, or per IP address when signed out.

## GET /api/health

Public. Returns 200 while PostgreSQL is reachable, otherwise 503.

```json
{ "data": { "status": "ok", "services": { "api": "up", "database": "up", "redis": "up" } } }
```

- `status`: `ok`, `degraded` (Redis is down or not configured) or `unavailable` (PostgreSQL is down)
- `redis`: `up`, `down` or `disabled`

## GET /api/health/live

Public. Returns 200 while the server is running, without using the database. For host and uptime checks.

## Authentication

The session is a JWT in the httpOnly cookie `taskflow_session`, valid for 7 days. State-changing requests that carry an `Origin` header must come from `CLIENT_ORIGIN`.

| Endpoint                     | Body                             | Result                                                                                                                                                       |
| ---------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/auth/register`    | `name`, `email`, `password`      | 201 `{ user }`, starts a session                                                                                                                             |
| `POST /api/auth/login`       | `email`, `password`              | 200 `{ user }`, starts a session                                                                                                                             |
| `POST /api/auth/demo`        | None                             | 200 `{ user }`, signed in to the shared demo account. That account gets 403 for every `DELETE` and for changes under `/teams`, `/invitations` and `/auth/me` |
| `POST /api/auth/logout`      |                                  | 204                                                                                                                                                          |
| `GET /api/auth/me`           |                                  | 200 `{ user }`                                                                                                                                               |
| `GET /api/auth/socket-token` |                                  | 200 `{ token }`, valid for 60 seconds                                                                                                                        |
| `PATCH /api/auth/me`         | `name`, `avatar` (any)           | 200 `{ user }`                                                                                                                                               |
| `PUT /api/auth/me/password`  | `currentPassword`, `newPassword` | 200 `{ user }`, ends other sessions                                                                                                                          |

- Passwords: at least 8 characters and at most 72 bytes.
- `avatar`: `teal`, `sky`, `violet`, `rose`, `amber` or `slate`.
- Limits per 15 minutes: 50 sign-in and sign-up requests per IP address, and 10 failed passwords per IP address and account.

## Teams

A session is required. People outside the team get 404.

| Endpoint                                    | Allowed                   | Body                                                                   |
| ------------------------------------------- | ------------------------- | ---------------------------------------------------------------------- |
| `POST /api/teams`                           | Anyone signed in          | `name`, `description`                                                  |
| `GET /api/teams`                            | Own teams                 |                                                                        |
| `GET /api/teams/:teamId`                    | Members                   |                                                                        |
| `PATCH /api/teams/:teamId`                  | Owner                     | `name`, `description` (any)                                            |
| `DELETE /api/teams/:teamId`                 | Owner                     |                                                                        |
| `POST /api/teams/:teamId/transfer`          | Owner                     | `userId`                                                               |
| `GET /api/teams/:teamId/members`            | Members                   |                                                                        |
| `GET /api/teams/:teamId/workload`           | Members                   | Unfinished tasks and hours per person, in projects the caller can open |
| `PATCH /api/teams/:teamId/members/:userId`  | Owner, admin              | `role`                                                                 |
| `DELETE /api/teams/:teamId/members/:userId` | Owner, admin, or yourself |                                                                        |
| `GET /api/teams/:teamId/invitations`        | Owner, admin              |                                                                        |
| `POST /api/teams/:teamId/invitations`       | Owner, admin              | `email`, `role`                                                        |
| `DELETE /api/teams/:teamId/invitations/:id` | Owner, admin              |                                                                        |

People can only manage, assign and invite to roles below their own. The owner must transfer ownership before leaving.

## Invitations

| Endpoint                        | Access                           | Body    |
| ------------------------------- | -------------------------------- | ------- |
| `POST /api/invitations/preview` | Public                           | `token` |
| `POST /api/invitations/accept`  | Signed in with the invited email | `token` |

The token is returned only when the invitation is created. It works once and expires after 7 days (410 afterwards). Inviting the same email again replaces the earlier link.

## Projects

Owners, admins and managers of the team can open and manage every project in it. Members can open only projects they are added to. A member whose project role is `LEAD` can manage that project. Anything a person cannot open returns 404.

| Endpoint                                          | Allowed               | Body or query                                                                 |
| ------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------- |
| `POST /api/projects`                              | Owner, admin, manager | `teamId`, `name`, `description`, `status`, `priority`, `startDate`, `dueDate` |
| `GET /api/projects`                               | Own projects          | `teamId`, `status`                                                            |
| `GET /api/projects/:projectId`                    | Can open              |                                                                               |
| `PATCH /api/projects/:projectId`                  | Can manage            | Any project field except `teamId`                                             |
| `DELETE /api/projects/:projectId`                 | Owner, admin          |                                                                               |
| `GET /api/projects/:projectId/activity`           | Can open              | `cursor`, `limit`                                                             |
| `GET /api/projects/:projectId/members`            | Can open              |                                                                               |
| `POST /api/projects/:projectId/members`           | Can manage            | `userId`, `role`                                                              |
| `PATCH /api/projects/:projectId/members/:userId`  | Can manage            | `role`                                                                        |
| `DELETE /api/projects/:projectId/members/:userId` | Can manage            |                                                                               |

- Project status: `PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`
- Priority: `LOW`, `MEDIUM`, `HIGH`, `URGENT`
- Project role: `LEAD`, `CONTRIBUTOR`
- Dates are `YYYY-MM-DD`. The due date cannot be before the start date.
- `progress` is the percentage of tasks that are done.

## Tasks

| Endpoint                                 | Allowed                 | Body or query                                                                                        |
| ---------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /api/projects/:projectId/tasks`     | Can open                | `q`, `status`, `priority`, `assigneeId` (or `unassigned`), `sort`, `order`                           |
| `POST /api/projects/:projectId/tasks`    | Can manage              | `title`, `description`, `status`, `priority`, `assigneeId`, `startDate`, `dueDate`, `estimatedHours` |
| `GET /api/tasks`                         | Own tasks               | `q`, `status`, `priority`, `open`, `sort`, `order`, `page`, `pageSize`                               |
| `GET /api/tasks/:taskId`                 | Can open                |                                                                                                      |
| `PATCH /api/tasks/:taskId`               | Can manage, or assignee | Any task field; assignees only `status`, `description`, `estimatedHours`                             |
| `POST /api/tasks/:taskId/move`           | Can manage, or assignee | `status`, `beforeId`                                                                                 |
| `DELETE /api/tasks/:taskId`              | Can manage              |                                                                                                      |
| `POST /api/tasks/:taskId/subtasks`       | Can manage, or assignee | `title`                                                                                              |
| `PATCH /api/tasks/:taskId/subtasks/:id`  | Can manage, or assignee | `title`, `isCompleted`                                                                               |
| `DELETE /api/tasks/:taskId/subtasks/:id` | Can manage, or assignee |                                                                                                      |
| `GET /api/tasks/:taskId/comments`        | Can open                | `cursor`, `limit`                                                                                    |
| `POST /api/tasks/:taskId/comments`       | Can open                | `content`                                                                                            |
| `DELETE /api/tasks/:taskId/comments/:id` | Author, or can manage   |                                                                                                      |

- Task status: `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`
- `sort`: `position` (project lists only), `dueDate` or `createdAt`. Tasks without a due date come last.
- `beforeId` is the task the moved one should sit above. Leave it out to place the task last. A task that is no longer in that column returns 409.
- Tasks can be assigned to anyone in the team. Someone outside the project is added to it as a contributor.
- Comments are newest first. Pass `nextCursor` as `cursor` for older ones.

## AI assistant

A session is required. Plans are private to the person who requested them.

| Endpoint                         | Body or query                                            | Result                             |
| -------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| `GET /api/ai/status`             |                                                          | `{ configured }`                   |
| `POST /api/ai/task-breakdown`    | `prompt` (10 to 4000 characters), `projectId` (optional) | 201 `{ generation }`               |
| `GET /api/ai/history`            | `page`, `pageSize`                                       | `{ items, page, pageSize, total }` |
| `GET /api/ai/history/:id`        |                                                          | `{ generation }`                   |
| `POST /api/ai/history/:id/tasks` | `projectId`, `tasks`                                     | 201 `{ generation, addedCount }`   |

- Generating a plan never creates tasks. Only the last endpoint does, for the suggestions sent to it. It adds all of them or none.
- Each item in `tasks` has the suggestion's `key`, plus `title`, `description`, `priority` and `estimatedHours`, which may be edited. A suggestion can be added once (409 afterwards).
- Adding tasks requires permission to manage the project.
- Limit: 20 generations per person per hour.
- Generating can take over a minute, because a backup model may be tried.

| Status | Code                  | Meaning                                                     |
| ------ | --------------------- | ----------------------------------------------------------- |
| 503    | `AI_NOT_CONFIGURED`   | No API key is set                                           |
| 503    | `AI_KEY_REJECTED`     | Google rejected the key                                     |
| 429    | `AI_RATE_LIMITED`     | Google's free limit was reached                             |
| 503    | `AI_UNAVAILABLE`      | Google is overloaded or unreachable                         |
| 504    | `AI_TIMEOUT`          | No answer in time                                           |
| 422    | `AI_BLOCKED`          | Google declined the request                                 |
| 502    | `AI_INVALID_RESPONSE` | The answer was cut off or did not match the expected format |
| 502    | `AI_FAILED`           | Any other refusal                                           |

## Notifications

People see and change only their own.

| Endpoint                            | Query                        | Result                                                  |
| ----------------------------------- | ---------------------------- | ------------------------------------------------------- |
| `GET /api/notifications`            | `unread`, `page`, `pageSize` | `{ notifications, unreadCount, page, pageSize, total }` |
| `PATCH /api/notifications/:id/read` |                              | `{ unreadCount }`                                       |
| `PATCH /api/notifications/read-all` |                              | `{ unreadCount }`                                       |

Types: `TASK_ASSIGNED`, `TASK_COMMENTED`, `TASK_COMPLETED`, `TASK_DUE_SOON`, `TASK_OVERDUE`, `PROJECT_UPDATED`

## Files

| Endpoint                                        | Input                                                                      | Result                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `POST /api/tasks/:taskId/attachments?name=`     | The file itself as the body, with `Content-Type: application/octet-stream` | 201 `{ attachment }`                                    |
| `GET /api/tasks/:taskId/attachments/:fileId`    |                                                                            | The file. Images open in the browser, the rest download |
| `DELETE /api/tasks/:taskId/attachments/:fileId` |                                                                            | 204                                                     |

Anyone who can see the project can read files. The assignee, the task's creator and managers can add them. Managers can delete any file, others only their own. Accepted: PNG, JPG, GIF, WebP, PDF, TXT, MD, CSV, DOCX, XLSX, PPTX and ZIP; the content must match the name. Limits: 2 MB a file, 20 MB a project and 200 MB in total (413 `STORAGE_FULL`), and 20 uploads a minute.

Registration and `PATCH /api/auth/me` accept an optional `timeZone`, such as `Asia/Kolkata`.

## Board columns

`PUT /api/projects/:projectId/columns` (can manage) takes `{ columns: [{ id?, status, name }] }`, the complete list in order, and returns `{ project }`. Leave out `id` for a new column. Up to 12 columns with different names, at least one for every status. An empty list brings back the standard columns. 409 if a listed column no longer exists.

`GET /api/projects/:projectId` returns `columns`, empty while the standard ones are used. Creating, updating and moving a task accept `columnId`, which must belong to the task's status. Without it, a new status puts the task in the first column of that status.

## Weekly reports

| Endpoint                                            | Access     | Result                                                                                                                                            |
| --------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/projects/:projectId/reports`              | Can open   | `{ reports }`, the latest 20, newest first                                                                                                        |
| `POST /api/projects/:projectId/reports`             | Can manage | 201 `{ report }`. Covers the last 7 days. 409 if the project has no tasks. Fails like the other AI requests, and shares their limit of 20 an hour |
| `DELETE /api/projects/:projectId/reports/:reportId` | Can manage | 204                                                                                                                                               |

A report has `stats`, counted by the server, and `content` with `summary`, `highlights`, `risks` and `suggestions`, written by the AI.

## Task dependencies

Only for people who manage the project. Both tasks must be in the same project.

| Endpoint                                          | Body          | Result                                                              |
| ------------------------------------------------- | ------------- | ------------------------------------------------------------------- |
| `POST /api/tasks/:taskId/dependencies`            | `dependsOnId` | `{ task }`. 409 if the tasks would depend on each other in a circle |
| `DELETE /api/tasks/:taskId/dependencies/:otherId` |               | 204                                                                 |

Tasks include `dependsOn`, a list of `{ id, title, status }`. A single task also includes `neededBy`. Changing the status of a waiting task to `IN_PROGRESS`, `IN_REVIEW` or `DONE` fails with 409. A task that had already started may still move between columns, except to `DONE`.

## Live events (Socket.IO)

Connect with `auth: { token }` from `GET /api/auth/socket-token`. A refused connection fails with `UNAUTHORIZED`.

| Sent by the page                      | Meaning                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| `project:join` (project id, callback) | Follow one project. Replies `{ ok: true }` or `{ ok: false, code }`. Limit: 60 a minute |
| `project:leave`                       | Stop following                                                                          |

| Sent by the server   | Content                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `project:changed`    | `projectId`, `type`, `taskId`, `actorId`. Fetch the data through the API |
| `work:changed`       | `projectId`. Sent on any page to everyone who can open the project       |
| `notification:new`   | The notification                                                         |
| `notifications:read` | `unreadCount`                                                            |
| `team:changed`       | `teamId`. Fetch the data through the API                                 |
| `access:changed`     | `projectIds` to join again, because the person's access changed          |

Change types: `project.updated`, `project.deleted`, `members.changed`, `task.created`, `task.updated`, `task.moved`, `task.deleted`, `tasks.added`, `subtask.changed`, `comment.created`, `comment.deleted`, `dependencies.changed`, `attachment.added`, `attachment.deleted`, `report.created`, `report.deleted`, `columns.changed`

Send the socket's id as `X-Socket-Id` with API requests to avoid being told about your own changes.

## Analytics, calendar and search

All cover only projects the person can open.

| Endpoint                                 | Query                                                                                                                                                          | Result                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /api/analytics/overview`            | `teamId` (optional)                                                                                                                                            | `{ analytics }`                                                             |
| `GET /api/analytics/projects/:projectId` |                                                                                                                                                                | `{ analytics }`                                                             |
| `GET /api/calendar`                      | `from`, `to` (up to 62 days apart), `mine`                                                                                                                     | `{ tasks, projects, truncated }`                                            |
| `GET /api/calendar/feed`                 |                                                                                                                                                                | `{ active }`: whether the caller has a calendar link                        |
| `POST /api/calendar/feed`                |                                                                                                                                                                | 201 `{ token }`, shown once. Replaces any earlier link                      |
| `DELETE /api/calendar/feed`              |                                                                                                                                                                | 204                                                                         |
| `GET /api/calendar/feed/:token.ics`      | No sign-in: the token is the permission                                                                                                                        | iCalendar file with own unfinished tasks and project deadlines              |
| `GET /api/search`                        | `q`                                                                                                                                                            | `{ projects, tasks }`, at most 6 of each                                    |
| `GET /api/search/tasks`                  | `q`, `teamId`, `projectId`, `assigneeId` (or `unassigned`), `status`, `priority`, `open`, `dueFrom`, `dueTo`, `noDueDate`, `sort`, `order`, `page`, `pageSize` | `{ tasks, page, pageSize, total }`. `q` also covers comments and file names |
| `GET /api/search/options`                |                                                                                                                                                                | `{ teams, projects, people }` to filter by                                  |

`analytics` contains `totals`, `byStatus`, `byPriority`, `members`, `unassigned`, `weeks` (the last 8, starting on Mondays) and `projects`. The calendar returns at most 1000 tasks and sets `truncated` when there are more.
