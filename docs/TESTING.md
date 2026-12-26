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

## Results: phase 4 (26 December 2026)

115 of 115 automated tests passed, using a stand-in for Gemini that returns response formats copied from real calls. The browser run in Edge used the real Gemini API and passed all 10 checks.

| Area            | Checked                                                                           | Method                  |
| --------------- | --------------------------------------------------------------------------------- | ----------------------- |
| Real generation | "An online shopping website for handmade gifts" gave a usable multi-phase plan    | Edge, real API          |
| Bad answers     | Not JSON, cut off, wrong shape, unknown priority, no tasks, too many tasks, empty | Automated               |
| Failures        | Rate limit, overload, rejected key, blocked, timeout, network error, missing key  | Automated               |
| Backup model    | Used when the first is overloaded, and reported truthfully                        | Automated, real API     |
| Approval        | Only approved tasks added, with edits, once, all or none; simultaneous approvals  | Automated, Edge         |
| Access          | Plans are private; adding needs permission to manage the project                  | Automated               |
| Limits          | 20 generations per person per hour                                                | Automated               |
| Failure screen  | Error shown, idea kept, no plan displayed                                         | Edge, simulated failure |

`gemini-3.8-flash` was overloaded during every real call, so a successful answer from it has not been seen yet.

## Results: phase 3 (26 December 2026)

89 of 89 automated tests passed. A two-user browser run in Edge passed all 32 checks.

| Area                  | Checked                                                                            | Method          |
| --------------------- | ---------------------------------------------------------------------------------- | --------------- |
| Access                | Create, open, edit and delete by role; projects hidden from people outside them    | Automated, Edge |
| Assignees             | Can update progress, cannot change planning fields or other tasks                  | Automated, Edge |
| Board order           | Moves within and between columns, 30 inserts in one gap, 6 simultaneous moves      | Automated       |
| Drag and drop         | Mouse and keyboard moves survive a reload; a failed move is put back and explained | Edge            |
| Dates                 | Invalid dates, due date before start date, partial updates                         | Automated, Edge |
| Finding tasks         | Search, filters, sorting, paging                                                   | Automated, Edge |
| Subtasks and comments | Permissions, paging, deletion                                                      | Automated, Edge |
| Layout                | Project page and My Tasks at 375 px                                                | Edge            |

These tests found two bugs, now fixed: keyboard moves skipped empty columns, and the project page scrolled sideways on phones.

## Results: phase 2 (25 December 2026)

67 of 67 automated tests passed. A two-user browser run in Edge passed all 25 checks.

| Area        | Checked                                                                                 | Method          |
| ----------- | --------------------------------------------------------------------------------------- | --------------- |
| Accounts    | Registration, duplicate email, invalid input, login, logout, profile, password change   | Automated, Edge |
| Sessions    | Missing, altered, expired, wrong-audience and unsigned tokens; other devices signed out | Automated       |
| Abuse       | Guess limiting per account, requests from other sites                                   | Automated       |
| Roles       | Team, member and invitation actions by role; outsiders get 404                          | Automated       |
| Invitations | Single use, simultaneous use, expiry, replacement, wrong account, revoking              | Automated       |
| Two users   | Invite, sign up from the link, join, role change, removal, team deletion                | Edge            |
| Layout      | Team and settings pages at 375 px without horizontal overflow                           | Edge            |

These tests found one bug, now fixed: managers could remove members.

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

- Sockets and notifications: not built yet
- Dragging by touch on a real phone or tablet
- Browsers other than Edge, screen readers, and load
