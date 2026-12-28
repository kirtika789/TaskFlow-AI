# Project progress

Read this first in every session, then check `git status` and open only the files needed for the next task. Last updated: 28 December 2026.

## A. Overview

- **Project:** TaskFlow AI, an AI-powered project management platform
- **Goal:** a functional, secure SaaS app for technical interviews and a portfolio
- **Stack:** React, Vite, Tailwind CSS; Express, Prisma 7.10.1, PostgreSQL 18; Redis, Socket.IO, Gemini, dnd-kit, Recharts
- **Stage:** the MVP and version 2 are complete and online

## B. Completed work

- **Repository:** npm workspaces, ESLint, Prettier, Git
- **Backend:** environment validation, Prisma and Redis clients, central errors, rate limiting, health route, graceful shutdown
- **Database:** 17 models. Migrations `20261225000000_init` and `20261226000000_ai_history_tracking` (adds `model`, `errorCode` and `addedKeys` to `AIHistory`) and `20261227000000_task_completed_by` (adds `Task.completedBy`) and `20261228000000_task_dependencies` (adds `TaskDependency`) and `20261228100000_attachments_time_zone` (adds `Attachment`, `AttachmentContent` and `User.timeZone`) and `20261228200000_calendar_feed_weekly_reports` (adds `WeeklyReport` and `User.calendarTokenHash`) and `20261228300000_board_columns` (adds `BoardColumn` and `Task.columnId`), applied to both local databases; Render applies them online when it starts
- **Authentication:** register, login, logout, profile, password change; JWT in an httpOnly cookie; guess limiting; origin check
- **Teams:** create, edit, delete, transfer, leave; member roles; hashed one-time invitation links
- **Projects:** create, edit, delete, people, dates, status, priority, progress calculated from tasks
- **Tasks:** create, edit, delete, assign, subtasks, comments, search, filters, sorting, My Tasks
- **Board:** drag with mouse, touch or keyboard; order and status saved in PostgreSQL
- **AI assistant:** Gemini plans with phases, tasks, priorities, estimates and dependencies; edit, approve or reject each one; private history
- **Live updates:** Socket.IO with 60-second tokens and authorised project rooms; pages recover after reconnecting. Dashboard, Analytics, Calendar, My Projects and My Tasks follow every project the person can open (`work:changed`, `useWorkChanges`)
- **Notifications:** saved with the change that caused them; bell, pop-up message, history page, read and unread
- **Reminders:** due soon and overdue, at startup and every 15 minutes, never repeated
- **Redis:** rate limits, cached project task counts, Socket.IO adapter; all have fallbacks
- **Activity log:** written with every project, task and AI approval, shown in each project's Activity tab
- **Analytics:** totals, weekly trend, status, priority, people and project progress; filter by team or project
- **Password fields:** `PasswordField` has a show and hide button; use it for every password
- **Themes:** Light and Dark Emerald, saved per browser (`client/src/lib/theme.js`)
- **Demo:** "Try the demo" on the login page opens one shared demo with the same data for everyone (the user's choice, to save the free limits). It is built again at most once a day, when someone opens it (`server/src/services/demo.js`). `isRefusedInDemo` lists what is turned off
- **Sleeping server:** the app retries for 90 seconds and says the server is waking up (`whenAwake` in `client/src/api/client.js`)
- **Board columns:** edited in project settings (`server/src/services/columns.js`, `client/src/components/projects/ColumnsCard.jsx`). Each belongs to one of the five statuses
- **Weekly report:** Reports tab of a project (`server/src/services/reports.js`, `client/src/components/projects/ProjectReports.jsx`)
- **Calendar link:** created in Settings (`server/src/services/calendarFeed.js`, `server/src/lib/ics.js`)
- **Search page:** `/search`, filters kept in the address (`client/src/pages/Search.jsx`, `searchTasks` in `server/src/services/tasks.js`)
- **Workload:** hours due per person on the team page (`server/src/services/workload.js`)
- **Files:** up to 2 MB each on tasks, stored in PostgreSQL (`server/src/services/attachments.js`, `client/src/components/tasks/Attachments.jsx`)
- **Time zones:** each person's own zone decides their reminders. Taken from the browser at registration, changed in Settings
- **Dependencies:** a task cannot start or finish until the tasks it depends on are done (`server/src/services/dependencies.js`). Circles are refused. AI tasks approved together are linked
- **Timeline:** Gantt view in each project, drawn without a library (`client/src/lib/timeline.js`)
- **CSV export:** tasks from a project or My Tasks with the current filters, and every Analytics table (`client/src/lib/csv.js`). Files are made in the browser from data the person already has
- **Calendar and search:** month view of deadlines; search with Ctrl+K
- **Deployment files:** `render.yaml`, `vercel.json`, `/api/health/live`, `TRUST_PROXY_HOPS`
- **API:** all endpoints are listed in `docs/API_DOCUMENTATION.md`
- **Frontend:** responsive layout, sign-in and sign-up, dashboard, projects, board and list views, task details, My Tasks, teams, invitations, settings
- **Tests:** 229 automated, in `server/tests/`. They replace `fetch`, so they never use the Gemini quota

- **Dependencies added:** bcrypt, jsonwebtoken (phase 2); @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities (phase 3); socket.io, @socket.io/redis-adapter, socket.io-client (phase 5); recharts (phase 6)

Key files: `server/src/realtime.js` (sockets and rooms), `server/src/services/events.js` (`changeProject`: use it for every project change), `server/src/services/notifications.js`, `server/src/services/reminders.js`, `server/src/lib/cache.js`, `client/src/context/LiveContext.jsx`, `client/src/hooks/useLive.js`, `server/src/lib/permissions.js` and `server/src/services/access.js` (who can do what), `server/src/services/tasks.js` (board order), `server/src/routes/schemas.js`, `client/src/pages/ProjectDetail.jsx`, `client/src/components/tasks/Board.jsx`, `client/src/lib/work.js`

## C. Current status

- **Working:** everything in section B
- **Not implemented:** ideas for later, listed in `README.md`
- **AI limits:** `gemini-3.8-flash` was overloaded in every test on 26 December 2026, so the backup `gemini-3.6-flash` answered. A plan took about 40 seconds. Google does not publish the free request limits
- **Limitations:** rejected AI suggestions are not remembered after a reload; suggested phases are saved as text in the task description, and so are dependencies on suggestions approved at another time. No password reset or email verification (the user does not want them). Signing out clears the cookie but does not revoke a copied token; changing the password does
- **Known bugs:** none. Times saved before the UTC fix were corrected in the local `taskflow` database on 27 December 2026
- **Dependency warnings:** none. `overrides` in the root `package.json` updates `effect` and `mysql2`, which Prisma 7.10.1 pins to older versions. Remove the overrides when a newer Prisma no longer needs them. npm ignores changed overrides while the old lock entries exist, so check `npm audit` after editing them; `npm ls` marks both as invalid, which is expected
- **Testing:** see `docs/TESTING.md`

## D. Next tasks

Version 2. The live overview pages, CSV export, dependencies, the Gantt timeline, files, time zones, workload, advanced search, the calendar link, weekly reports and custom board columns are done. Version 2 is complete. The user approved additive database changes and pushing each feature once its tests pass.

1. Update the interview guide PDF, only when the user asks. It is never committed
2. Mock interview, when the user asks

Not wanted by the user, do not propose again: password reset, email verification and invitations by email.

## E. Technical decisions

- Responses are `{ data }` or `{ error: { code, message, details? } }`
- Throw helpers from `server/src/lib/errors.js`; never send errors from routes
- Emails are stored in lower case
- Routes stay thin; database logic lives in `server/src/services/`
- Outsiders get 404 for teams, members without permission get 403
- `client/src/lib/roles.js` mirrors the server rules only to hide controls
- General rate limits are raised when `NODE_ENV=test`; the password guess limits (10 per address and account, 50 per account) are not
- Project access: owners, admins and managers manage every team project; members see only projects they are added to; a project Lead manages that project
- Assignees may change only status, description, estimate and subtasks
- Anyone in the team can be assigned a task; assigning adds them to the project as a contributor (`ensureAssignable`)
- Board changes take a row lock on the project (`lockProject`), so simultaneous moves cannot collide
- Dates are `YYYY-MM-DD` strings in the API
- Gemini is called through its Interactions API with plain `fetch` (`server/src/services/gemini.js`); no SDK
- The backup model is tried only for overload, rate limit or timeout. The model used is always recorded
- One Zod schema both instructs Gemini and checks its answer (`server/src/services/ai.js`)
- AI tasks are created only by `POST /api/ai/history/:id/tasks`, all or none
- Redis must stay optional: every use needs a fallback
- No BullMQ; reminders are a scheduled job with `Notification.dedupeKey`
- Database connections must stay in UTC (`server/src/lib/prisma.js`)
- Analytics are cached per project, never per person
- Theme colours are variables in `client/src/index.css`. Use tokens such as `bg-surface` or `text-on-brand`, never fixed colours, and check both themes
- `client/public/theme.js` is a separate file because the security policy blocks inline scripts
- `ROLE_HELP` in `client/src/lib/roles.js` must match the server permissions
- Pages are loaded on demand in `client/src/App.jsx`
- Live events carry what changed, never content; pages fetch data through the API
- `APP_TIMEZONE` (default Asia/Kolkata) decides "today" for analytics, and for reminders of people without a saved time zone
- Edit forms for shared records use `useStoredForm`, which saves only changed fields
- Keep `prisma`, `@prisma/client` and `@prisma/adapter-pg` on the same version
- Do not use npm's `--prefer-offline`; stale cache data broke an install
- Full reasoning: `docs/ARCHITECTURE.md`

## F. Commands

| Task                            | Command                                     |
| ------------------------------- | ------------------------------------------- |
| Start Redis (after each reboot) | `npm run redis:start`                       |
| Start frontend and backend      | `npm run dev`                               |
| Only backend / only frontend    | `npm run dev:server` / `npm run dev:client` |
| New migration                   | `npm run db:migrate -- --name <name>`       |
| Apply migrations                | `npm run db:deploy`                         |
| Test, lint, build               | `npm test`, `npm run lint`, `npm run build` |

## G. GitHub

- **Branch:** `main`. Run `git log -1` for the latest commit
- **Commit identity:** Kirtika
- **Remote:** `origin`, https://github.com/kirtika789/TaskFlow-AI (private)
- **Last push:** run `git log origin/main -1`. Run `git status -sb` to see unpushed commits

## H. Deployment

- **Local:** working
- **Online:** https://taskflow-ai-orpin.vercel.app (Vercel), https://taskflow-ai-api-w466.onrender.com (Render), Neon, Upstash. Pushing to `main` redeploys
- **Demo data online:** team "Launch Crew" with asha, ben, maya and leo (`<name>.demo@example.com`). The user asked to keep it and has the password; it is not stored in the repository
- **Variables:** listed in `server/.env.example` and `docs/DEPLOYMENT.md`
- **Proxies:** `TRUST_PROXY_HOPS` is 4 in `render.yaml`, checked online
