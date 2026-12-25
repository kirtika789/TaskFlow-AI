# Testing

## Automated tests

```powershell
npm test
npm run lint
npm run build
```

Backend tests use `TEST_DATABASE_URL` and refuse to run without it, so they never write to the development database. After a new migration, apply it to the test database too:

```powershell
$env:DATABASE_URL = "<your TEST_DATABASE_URL>"; npm run db:deploy; Remove-Item Env:DATABASE_URL
```

The shared rate-limit test is skipped when Redis is not running.

## Results: phase 1 (25 December 2026)

13 of 13 automated tests passed on PostgreSQL 18 with Memurai 4.1.2.

| Area                  | Checked                                                       | Method    |
| --------------------- | ------------------------------------------------------------- | --------- |
| Configuration         | Defaults, origins, invalid values, secrets absent from errors | Automated |
| API                   | Health, JSON 404, malformed JSON, CORS                        | Automated |
| Database              | Duplicate membership rejected, team deletion cascades         | Automated |
| Rate limiting         | Counts shared through Redis, memory fallback after disconnect | Automated |
| Redis down at startup | API works and reports `degraded`                              | Script    |
| PostgreSQL down       | Health returns 503 and `unavailable`                          | Script    |
| Layout                | No horizontal overflow at 1366, 820 and 375 px                | Edge      |
| Navigation            | Every route, mobile menu, Escape to close, refresh button     | Edge      |
| Console               | No errors or warnings                                         | Edge      |

## Not tested yet

- Authentication, permissions, projects, tasks, AI, sockets and notifications: not built yet
- Browsers other than Edge, screen readers, and load
