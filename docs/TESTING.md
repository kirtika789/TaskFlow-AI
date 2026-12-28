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

Start Redis first: the cache tests need it, and the shared rate-limit test is skipped without it.

## Results: shared demo and sleeping server (28 December 2026)

230 of 230 automated tests passed. New ones cover two visitors arriving at once, the daily replacement, and what the demo refuses. In Edge, on a production build on a local computer, the 502 page of a starting server was imitated: the app showed the waking message and then opened by itself. The demo now shares one copy, so the separate copies described below no longer exist.

## Results: demo (28 December 2026)

229 of 229 automated tests passed, 5 of them new: sample data, separate copies, no file uploads, no password, and deletion after a day without touching other accounts. The browser checks passed in Edge on a production build on a local computer.

## Results: board columns (28 December 2026)

224 of 224 automated tests passed, 13 of them new: renaming, reordering, removing, permissions, and moving tasks between columns of one status. The browser checks passed in Edge on a production build on a local computer: editing, dragging with the mouse and the keyboard, live changes, and a phone size. The earlier checks of the standard board passed again. One problem was found and fixed: the board scrolled away when a card was dragged to the last visible column.

## Results: weekly reports and calendar link (28 December 2026)

211 of 211 automated tests passed, 11 of them new: counts, permissions, AI failures, what is sent to the AI, replacing and removing the link, and the iCalendar format. The browser checks passed in Edge on a production build on a local computer, with one report written by the real Gemini service. The link has not been added to a real Google Calendar account.

## Results: search and workload (28 December 2026)

200 of 200 automated tests passed, 7 of them new: access to other people's projects, comments and file names, combined filters, paging, and hours per person. All 14 browser checks passed in Edge on a production build on a local computer, on a desktop and a phone size, in both themes.

## Results: files and time zones (28 December 2026)

193 of 193 automated tests passed, 17 of them new: accepted and refused types, size limits, simultaneous uploads, permissions, deletion, and reminders in different time zones. The browser checks passed in Edge on a production build on a local computer: several files at once, clear reasons for refused files, opening an image, an unchanged download, deleting, and choosing a time zone.

## Results: dependencies and timeline (28 December 2026)

176 of 176 automated tests passed, 10 of them new: permissions, circles, simultaneous requests, deletion, waiting tasks and AI links. All 15 browser checks passed in Edge on a production build on a local computer.

| Checked                                                             | Result                                      |
| ------------------------------------------------------------------- | ------------------------------------------- |
| Dragging a waiting task to In progress                              | Card returns and the reason is shown        |
| Adding, removing and following dependencies in the task window      | Correct; circles refused                    |
| Timeline bars, arrows and scales, undated tasks and a mistyped year | Match the dates; listed below the chart     |
| Another change while the timeline is open, and phone width (375 px) | Updates live; page does not scroll sideways |

## Results: CSV export (28 December 2026)

Files were downloaded in Edge from a production build on a local computer and read back with a separate program (Python). All checks passed. There is no automated test for the export.

| Checked                                                                     | Result                            |
| --------------------------------------------------------------------------- | --------------------------------- |
| Hindi text, commas, quotes and line breaks                                  | Unchanged after reading back      |
| A task title that is a spreadsheet formula                                  | Saved as plain text               |
| 106 tasks from the board, 105 open tasks from My Tasks (more than one page) | All rows present                  |
| Filters, no matching tasks, and a failed request                            | Filtered; button off; error shown |
| Phone width (375 px)                                                        | Nothing scrolls sideways          |

## Results: live overview pages (28 December 2026)

166 of 166 automated tests passed. A production build then ran on a local computer without Redis, with two people signed in, and all 8 checks passed in Edge. After deployment, Calendar and Analytics on the live site updated in about 0.5 seconds in Edge, Chrome and Firefox.

| Checked                                                                                      | Result                  |
| -------------------------------------------------------------------------------------------- | ----------------------- |
| A renamed task appears on Dashboard, Calendar and My Tasks without a refresh or notification | In about 0.4 seconds    |
| A new finished task updates Dashboard, Analytics, Calendar and My Projects                   | Correct                 |
| 20 quick changes                                                                             | 2 reloads, final result |
| A person removed from the project stops seeing it on all five pages                          | Correct                 |

## Results: phase 7 (27 December 2026)

161 of 161 automated tests passed. The production build then ran on a local computer, behind a stand-in for Vercel that applied the headers and routing in `vercel.json`. All 109 browser checks passed.

| Area               | Checked                                                                                   | Method                     |
| ------------------ | ----------------------------------------------------------------------------------------- | -------------------------- |
| Earlier features   | Board, roles, live updates, notifications, Redis stopped, reconnecting, analytics, search | Edge, 95 checks            |
| Other browsers     | Live teams, live board, mouse dragging, five pages without errors                         | Chrome, Firefox            |
| Touch              | Hold and drag moves a card; a quick swipe scrolls                                         | Chrome, simulated touch    |
| AI                 | A real plan of 12 tasks in 27 seconds, from the backup model                              | Edge, real API             |
| Teams              | Members, invitations and new teams appear without a refresh                               | Automated, Chrome, Firefox |
| Completed by       | Credit goes to the person who finished the task                                           | Automated                  |
| Clean installation | Backend with production packages only; frontend install and build                         | Script                     |

## Results: phase 6 (27 December 2026)

159 of 159 automated tests passed, and all browser checks in Edge passed.

| Area             | Checked                                                                       | Method          |
| ---------------- | ----------------------------------------------------------------------------- | --------------- |
| Analytics        | Totals, status, priority, people, weeks and overdue against known data        | Automated, Edge |
| Analytics access | Only visible projects counted, even from a warm cache; other projects refused | Automated, Edge |
| Calendar         | Ranges, access, only my tasks, busy days, project deadlines, phone list       | Automated, Edge |
| Search           | Case, order, access, keyboard use                                             | Automated, Edge |
| Times            | Exact moment stored whatever the database time zone                           | Automated       |
| Layout           | 12 pages without sideways scrolling on phone, tablet and desktop sizes        | Edge            |
| Failures         | A page that cannot be downloaded shows a message and keeps the menu           | Edge            |

The time test was added after a bug was found: times were saved 5 hours 30 minutes early when PostgreSQL ran in India time.

## Results: phase 5 (26 December 2026)

150 of 150 automated tests passed. Two runs in Edge with two people signed in passed all 40 checks.

| Area             | Checked                                                                                   | Method          |
| ---------------- | ----------------------------------------------------------------------------------------- | --------------- |
| Socket sign-in   | Missing, invalid, expired, outdated and wrong-purpose tokens refused                      | Automated       |
| Project rooms    | Outsiders refused and sent nothing; removal, role change and deletion take effect at once | Automated, Edge |
| Live updates     | Every change type; own changes not echoed; tasks, comments, progress and activity         | Automated, Edge |
| Editing together | Two people save different fields of one task and both survive                             | Edge            |
| Notifications    | Who is told for each event, privacy, paging, read and unread                              | Automated, Edge |
| Reminders        | Due soon, overdue, time zone, no duplicates with simultaneous runs, catch-up at startup   | Automated, Edge |
| Cache            | Served from Redis, refreshed after changes, safe against slow readers                     | Automated       |
| Redis down       | Never available: automated. Stopped and restarted while in use                            | Automated, Edge |
| Reconnecting     | Open page recovers after a server restart and a password change                           | Edge            |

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

## Results: online (28 December 2026)

163 of 163 automated tests passed. Four people were signed in to https://taskflow-ai-orpin.vercel.app, and all 14 checks passed.

| Area           | Checked                                                                                 | Method          |
| -------------- | --------------------------------------------------------------------------------------- | --------------- |
| Accounts       | Sign-up, secure first-party cookie, reload, sign-out, requests from other sites refused | Edge, script    |
| Live updates   | New members, notifications, and a dragged card seen by another person in about a second | Edge            |
| Access         | A person outside a project gets 404                                                     | Edge            |
| AI             | A plan of 12 tasks in 62 seconds; only the 4 approved tasks added                       | Edge, real API  |
| Layout         | Five pages at phone size, Dark Emerald theme                                            | Edge            |
| Browsers       | Sign-in and live connection                                                             | Chrome, Firefox |
| Visitor limits | The real address is counted; invented ones are ignored through Vercel                   | Script          |

This found one problem, now fixed: visitors were counted by a proxy's address and shared sign-in limits.

## Results: assignment and themes (27 December 2026)

162 of 162 automated tests passed.

| Area       | Checked                                                                                             | Method                |
| ---------- | --------------------------------------------------------------------------------------------------- | --------------------- |
| Assignment | Anyone in the team can be chosen, joins the project once, and is notified; outsiders refused        | Automated, Edge       |
| Themes     | Switching, reloading, other tabs, previews, phone layout; main pages viewed in Dark Emerald         | Edge                  |
| Colours    | Text at least 4.5:1 and status dots at least 3:1 in both themes; chart colours for colour blindness | Script                |
| Role help  | Shown for each role when inviting and in the member list                                            | Edge                  |
| Regression | Board and roles, 32 checks; Chrome, Firefox and touch, 14 checks                                    | Edge, Chrome, Firefox |

## Not tested yet

- Live updates across several server instances at once
- Dragging by touch on a real phone or tablet
- Safari, screen readers, and load
