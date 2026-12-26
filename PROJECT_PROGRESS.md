# Project progress

Read this first in every session, then check `git status` and open only the files needed for the next task. Last updated: 26 December 2026.

## A. Overview

- **Project:** TaskFlow AI, an AI-powered project management platform
- **Goal:** a functional, secure SaaS app for technical interviews and a portfolio
- **Stack:** React, Vite, Tailwind CSS; Express, Prisma 7.10.1, PostgreSQL 18; Redis, Socket.IO, Gemini, dnd-kit; later Recharts
- **Stage:** phase 5 of 7 complete. Next: phase 6, analytics, calendar and interface polish

## B. Completed work

- **Repository:** npm workspaces, ESLint, Prettier, Git
- **Backend:** environment validation, Prisma and Redis clients, central errors, rate limiting, health route, graceful shutdown
- **Database:** 12 models. Migrations `20261225000000_init` and `20261226000000_ai_history_tracking` (adds `model`, `errorCode` and `addedKeys` to `AIHistory`), applied to both databases
- **Authentication:** register, login, logout, profile, password change; JWT in an httpOnly cookie; guess limiting; origin check
- **Teams:** create, edit, delete, transfer, leave; member roles; hashed one-time invitation links
- **Projects:** create, edit, delete, people, dates, status, priority, progress calculated from tasks
- **Tasks:** create, edit, delete, assign, subtasks, comments, search, filters, sorting, My Tasks
- **Board:** drag with mouse, touch or keyboard; order and status saved in PostgreSQL
- **AI assistant:** Gemini plans with phases, tasks, priorities, estimates and dependencies; edit, approve or reject each one; private history
- **Live updates:** Socket.IO with 60-second tokens and authorised project rooms; pages recover after reconnecting
- **Notifications:** saved with the change that caused them; bell, pop-up message, history page, read and unread
- **Reminders:** due soon and overdue, at startup and every 15 minutes, never repeated
- **Redis:** rate limits, cached project task counts, Socket.IO adapter; all have fallbacks
- **Activity log:** written with every project, task and AI approval, shown in each project's Activity tab
- **API:** all endpoints are listed in `docs/API_DOCUMENTATION.md`
- **Frontend:** responsive layout, sign-in and sign-up, dashboard, projects, board and list views, task details, My Tasks, teams, invitations, settings
- **Tests:** 150 automated, in `server/tests/`. They replace `fetch`, so they never use the Gemini quota

- **Dependencies added:** bcrypt, jsonwebtoken (phase 2); @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities (phase 3); socket.io, @socket.io/redis-adapter, socket.io-client (phase 5)

Key files: `server/src/realtime.js` (sockets and rooms), `server/src/services/events.js` (`changeProject`: use it for every project change), `server/src/services/notifications.js`, `server/src/services/reminders.js`, `server/src/lib/cache.js`, `client/src/context/LiveContext.jsx`, `client/src/hooks/useLive.js`, `server/src/lib/permissions.js` and `server/src/services/access.js` (who can do what), `server/src/services/tasks.js` (board order), `server/src/routes/schemas.js`, `client/src/pages/ProjectDetail.jsx`, `client/src/components/tasks/Board.jsx`, `client/src/lib/work.js`

## C. Current status

- **Working:** everything in section B
- **Partial:** live updates cover project pages and notifications. Dashboard, My Projects and My Tasks refresh when a notification arrives; Teams pages need a refresh
- **Not implemented:** analytics, calendar, search in the top bar
- **AI limits:** `gemini-3.8-flash` was overloaded in every test on 26 December 2026, so the backup `gemini-3.6-flash` answered. A plan took about 40 seconds. Google does not publish the free request limits
- **Limitations:** rejected AI suggestions are not remembered after a reload; suggested phases and dependencies are saved as text in the task description. No password reset or email verification (both need email, planned for version 2). Signing out clears the cookie but does not revoke a copied token; changing the password does
- **Known bugs:** none
- **Testing:** see `docs/TESTING.md`

## D. Next tasks

1. Analytics endpoints from real data: totals, overdue, by status and priority, per member, weekly trend; cached in Redis
2. Analytics page with Recharts and useful empty states
3. Calendar page: month view of task and project due dates
4. Search in the top bar
5. Load pages on demand: the main JavaScript file is just over 500 kB, which Vite warns about
6. Interface polish: loading and empty states, phones and tablets

## E. Technical decisions

- Responses are `{ data }` or `{ error: { code, message, details? } }`
- Throw helpers from `server/src/lib/errors.js`; never send errors from routes
- Emails are stored in lower case
- Routes stay thin; database logic lives in `server/src/services/`
- Outsiders get 404 for teams, members without permission get 403
- `client/src/lib/roles.js` mirrors the server rules only to hide controls
- General rate limits are raised when `NODE_ENV=test`; the password guess limit is not
- Project access: owners, admins and managers manage every team project; members see only projects they are added to; a project Lead manages that project
- Assignees may change only status, description, estimate and subtasks
- Only project members can be assigned tasks
- Board changes take a row lock on the project (`lockProject`), so simultaneous moves cannot collide
- Dates are `YYYY-MM-DD` strings in the API
- Gemini is called through its Interactions API with plain `fetch` (`server/src/services/gemini.js`); no SDK
- The backup model is tried only for overload, rate limit or timeout. The model used is always recorded
- One Zod schema both instructs Gemini and checks its answer (`server/src/services/ai.js`)
- AI tasks are created only by `POST /api/ai/history/:id/tasks`, all or none
- Redis must stay optional: every use needs a fallback
- No BullMQ; reminders are a scheduled job with `Notification.dedupeKey`
- Live events carry what changed, never content; pages fetch data through the API
- `APP_TIMEZONE` (default Asia/Kolkata) decides "today" for reminders, for everyone
- Edit forms for shared records use `useStoredForm`, which saves only changed fields
- When a page is built, remove its `phase` in `client/src/navigation.js` and route it in `App.jsx`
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
- **Last push:** pushed at the end of phase 5. Run `git status -sb` to see unpushed commits

## H. Deployment

- **Local:** working
- **Online:** not started, planned for phase 7
- **Variables:** listed in `server/.env.example` and `docs/DEPLOYMENT.md`
- **Open question:** whether Render asks for a payment method
- **Check in phase 7:** behind the frontend rewrite, `req.ip` may be the proxy, which would make visitors share rate limits
