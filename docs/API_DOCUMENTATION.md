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

All routes except health are limited to 300 requests per minute per IP address.

## GET /api/health

Public. Returns 200 while PostgreSQL is reachable, otherwise 503.

```json
{ "data": { "status": "ok", "services": { "api": "up", "database": "up", "redis": "up" } } }
```

- `status`: `ok`, `degraded` (Redis is down or not configured) or `unavailable` (PostgreSQL is down)
- `redis`: `up`, `down` or `disabled`

## Authentication

The session is a JWT in the httpOnly cookie `taskflow_session`, valid for 7 days. State-changing requests that carry an `Origin` header must come from `CLIENT_ORIGIN`.

| Endpoint                    | Body                             | Result                              |
| --------------------------- | -------------------------------- | ----------------------------------- |
| `POST /api/auth/register`   | `name`, `email`, `password`      | 201 `{ user }`, starts a session    |
| `POST /api/auth/login`      | `email`, `password`              | 200 `{ user }`, starts a session    |
| `POST /api/auth/logout`     |                                  | 204                                 |
| `GET /api/auth/me`          |                                  | 200 `{ user }`                      |
| `PATCH /api/auth/me`        | `name`, `avatar` (any)           | 200 `{ user }`                      |
| `PUT /api/auth/me/password` | `currentPassword`, `newPassword` | 200 `{ user }`, ends other sessions |

- Passwords: at least 8 characters and at most 72 bytes.
- `avatar`: `teal`, `sky`, `violet`, `rose`, `amber` or `slate`.
- Limits per 15 minutes: 50 sign-in and sign-up requests per IP address, and 10 failed passwords per IP address and account.

## Teams

A session is required. People outside the team get 404.

| Endpoint                                    | Allowed                   | Body                        |
| ------------------------------------------- | ------------------------- | --------------------------- |
| `POST /api/teams`                           | Anyone signed in          | `name`, `description`       |
| `GET /api/teams`                            | Own teams                 |                             |
| `GET /api/teams/:teamId`                    | Members                   |                             |
| `PATCH /api/teams/:teamId`                  | Owner                     | `name`, `description` (any) |
| `DELETE /api/teams/:teamId`                 | Owner                     |                             |
| `POST /api/teams/:teamId/transfer`          | Owner                     | `userId`                    |
| `GET /api/teams/:teamId/members`            | Members                   |                             |
| `PATCH /api/teams/:teamId/members/:userId`  | Owner, admin              | `role`                      |
| `DELETE /api/teams/:teamId/members/:userId` | Owner, admin, or yourself |                             |
| `GET /api/teams/:teamId/invitations`        | Owner, admin              |                             |
| `POST /api/teams/:teamId/invitations`       | Owner, admin              | `email`, `role`             |
| `DELETE /api/teams/:teamId/invitations/:id` | Owner, admin              |                             |

People can only manage, assign and invite to roles below their own. The owner must transfer ownership before leaving.

## Invitations

| Endpoint                        | Access                           | Body    |
| ------------------------------- | -------------------------------- | ------- |
| `POST /api/invitations/preview` | Public                           | `token` |
| `POST /api/invitations/accept`  | Signed in with the invited email | `token` |

The token is returned only when the invitation is created. It works once and expires after 7 days (410 afterwards). Inviting the same email again replaces the earlier link.
