# Project progress

Read this first in every session, then check `git status` and open only the files needed for the next task. Last updated: 26 December 2026.

## A. Overview

- **Project:** TaskFlow AI, an AI-powered project management platform
- **Goal:** a functional, secure SaaS app for technical interviews and a portfolio
- **Stack:** React, Vite, Tailwind CSS; Express, Prisma 7.10.1, PostgreSQL 18; Redis; later Socket.IO, Gemini, Recharts, dnd-kit
- **Stage:** phase 3 of 7 complete. Next: phase 4, AI assistant

## B. Completed work

- **Repository:** npm workspaces, ESLint, Prettier, Git
- **Backend:** environment validation, Prisma and Redis clients, central errors, rate limiting, health route, graceful shutdown
- **Database:** 12 models in migration `20261225000000_init`, applied to `taskflow` and `taskflow_test`
- **Authentication:** register, login, logout, profile, password change; JWT in an httpOnly cookie; guess limiting; origin check
- **Teams:** create, edit, delete, transfer, leave; member roles; hashed one-time invitation links
- **Projects:** create, edit, delete, people, dates, status, priority, progress calculated from tasks
- **Tasks:** create, edit, delete, assign, subtasks, comments, search, filters, sorting, My Tasks
- **Board:** drag with mouse, touch or keyboard; order and status saved in PostgreSQL
- **Activity log:** written with every project and task change, not shown yet
- **API:** all endpoints are listed in `docs/API_DOCUMENTATION.md`
- **Frontend:** responsive layout, sign-in and sign-up, dashboard, projects, board and list views, task details, My Tasks, teams, invitations, settings
- **Tests:** 89 automated, in `server/tests/`

- **Dependencies added:** bcrypt, jsonwebtoken (phase 2); @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities (phase 3)

Key files: `server/src/lib/permissions.js` and `server/src/services/access.js` (who can do what), `server/src/services/tasks.js` (board order), `server/src/routes/schemas.js`, `client/src/pages/ProjectDetail.jsx`, `client/src/components/tasks/Board.jsx`, `client/src/lib/work.js`

## C. Current status

- **Working:** everything in section B
- **Partial:** Redis is used for rate limiting only. Caching and the Socket.IO adapter come in phases 5 and 6
- **Not implemented:** AI, live updates, notifications, analytics, calendar. Other people's changes appear after a refresh until phase 5
- **Limitations:** no password reset or email verification (both need email, planned for version 2). Signing out clears the cookie but does not revoke a copied token; changing the password does
- **Known bugs:** none
- **Testing:** see `docs/TESTING.md`

## D. Next tasks

1. Gemini client on the backend, using `GEMINI_API_KEY` and `GEMINI_MODEL`, with structured JSON output
2. Validate every response with Zod; handle invalid JSON, rate limits, timeouts and a missing key honestly
3. Review screen: edit, approve or reject each suggestion
4. Add only approved tasks, through `createTask` rules, in one transaction
5. Save every attempt in `AIHistory` with its real status
6. Tests with a fake Gemini, then one real call

Phase 4 needs a Gemini API key in `server/.env` for the real call. Phase 5 can read `ActivityLog`.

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
- Redis must stay optional: every use needs a fallback
- No BullMQ; reminders will use a scheduled job and `Notification.dedupeKey`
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
- **Last push:** pushed at the end of phase 3. Run `git status -sb` to see unpushed commits

## H. Deployment

- **Local:** working
- **Online:** not started, planned for phase 7
- **Variables:** listed in `server/.env.example` and `docs/DEPLOYMENT.md`
- **Open question:** whether Render asks for a payment method
- **Check in phase 7:** behind the frontend rewrite, `req.ip` may be the proxy, which would make visitors share rate limits
