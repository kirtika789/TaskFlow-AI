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

This is the only endpoint so far. Authentication and team endpoints come in phase 2.
