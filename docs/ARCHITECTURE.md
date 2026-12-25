# Architecture

Items marked _(planned)_ are decided but not built yet.

## Overview

```
Browser (React) --/api--> Express --Prisma--> PostgreSQL   (source of truth)
                             |------ioredis--> Redis        (optional)
                             '------HTTPS----> Gemini       (planned)
```

One npm-workspaces repository: `client/` (React), `server/` (Express and Prisma) and `docs/`.

## Request flow

1. The browser calls `/api/...` on its own origin. Vite proxies this in development; the frontend host will rewrite it in production _(planned)_.
2. Express applies security headers, CORS, JSON parsing and rate limiting.
3. Routes validate input with Zod, check permissions, then use Prisma _(planned, phase 2 onward)_.
4. Success returns `{ "data": ... }`. Failure returns `{ "error": { code, message, details? } }` from one central handler, which never exposes internal errors.

## Key decisions

| Decision                                    | Reason                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| JWT in an httpOnly cookie _(planned)_       | JavaScript cannot read it. The same-origin rewrite keeps it a first-party cookie even though the hosts differ. |
| `User.tokenVersion`                         | Lets the server revoke issued tokens, for example after a password change.                                     |
| Short-lived socket token _(planned)_        | Sockets connect directly to the API host, where the cookie is not sent.                                        |
| Redis is optional                           | The client fails fast and reconnects in the background. PostgreSQL holds all durable data.                     |
| Scheduled job instead of BullMQ _(planned)_ | BullMQ's background polling would consume a free Redis quota. Reminders need only a periodic scan.             |
| Prisma pinned to 7.10.1                     | When chosen, `prisma` 8 had no matching stable `@prisma/client` 8.                                             |

## Data model

`Team -> Project -> Task -> Subtask / Comment` is the ownership chain, and deletion cascades down it. `TeamMember` and `ProjectMember` join users to teams and projects, each with a unique pair constraint.

- Deleting a user keeps their tasks, comments and activity, with the author set to null.
- A user who owns a team cannot be deleted until ownership is transferred.
- Activity and notifications survive task deletion, with the task reference set to null.

Fields added to the original specification:

| Field                    | Purpose                                                       |
| ------------------------ | ------------------------------------------------------------- |
| `Task.startDate`         | Required by the task features but missing from the model list |
| `Task.completedAt`       | Weekly productivity trends                                    |
| `Notification.dedupeKey` | A unique key that stops duplicate deadline reminders          |
| `User.tokenVersion`      | Token revocation                                              |

`Task.position` is fractional, so moving a card normally updates one row.

## Redis usage

- **Now:** rate-limit counters (`rl:<name>:<ip>`), falling back to process memory.
- **Planned:** dashboard cache with invalidation, and the Socket.IO adapter.
