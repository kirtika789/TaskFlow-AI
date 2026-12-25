# Project progress

Read this first in every session, then check `git status` and open only the files needed for the next task. Last updated: 26 December 2026.

## A. Overview

- **Project:** TaskFlow AI, an AI-powered project management platform
- **Goal:** a functional, secure SaaS app for technical interviews and a portfolio
- **Stack:** React, Vite, Tailwind CSS; Express, Prisma 7.10.1, PostgreSQL 18; Redis; later Socket.IO, Gemini, Recharts, dnd-kit
- **Stage:** phase 2 of 7 complete. Next: phase 3, projects and Kanban

## B. Completed work

- **Repository:** npm workspaces, ESLint, Prettier, Git
- **Backend:** environment validation, Prisma and Redis clients, central errors, rate limiting, health route, graceful shutdown
- **Database:** 12 models in migration `20261225000000_init`, applied to `taskflow` and `taskflow_test`
- **Authentication:** register, login, logout, profile, password change; JWT in an httpOnly cookie; guess limiting; origin check
- **Teams:** create, edit, delete, transfer, leave; member roles; hashed one-time invitation links
- **API:** health, auth, teams and invitations, listed in `docs/API_DOCUMENTATION.md`
- **Frontend:** responsive layout, sign-in and sign-up, protected routes, dashboard with teams and status, teams, invitations, settings
- **Tests:** 67 automated, in `server/tests/`

- **Dependencies added in phase 2:** bcrypt, jsonwebtoken

Key files: `server/src/lib/permissions.js` (role rules), `server/src/middleware/auth.js`, `server/src/services/`, `client/src/App.jsx`, `client/src/context/AuthContext.jsx`, `client/src/components/ui/`

## C. Current status

- **Working:** everything in section B
- **Partial:** Redis is used for rate limiting only. Caching and the Socket.IO adapter come in phases 5 and 6
- **Not implemented:** projects, tasks, AI, live updates, notifications, analytics, calendar
- **Limitations:** no password reset or email verification (both need email, planned for version 2). Signing out clears the cookie but does not revoke a copied token; changing the password does
- **Known bugs:** none
- **Testing:** see `docs/TESTING.md`

## D. Next tasks

1. Project create, edit, delete, status, priority, dates and progress
2. Project membership and access rules, built on `loadMembership` and `permissions.js`
3. Task create, edit, delete, assign, subtasks and comments
4. Kanban board with dnd-kit; every move is saved to PostgreSQL
5. Search, filters and sorting; My Tasks page
6. Permission tests for each role, and a browser test that a moved card survives a reload

Phase 4 needs a Gemini API key.

## E. Technical decisions

- Responses are `{ data }` or `{ error: { code, message, details? } }`
- Throw helpers from `server/src/lib/errors.js`; never send errors from routes
- Emails are stored in lower case
- Routes stay thin; database logic lives in `server/src/services/`
- Outsiders get 404 for teams, members without permission get 403
- `client/src/lib/roles.js` mirrors the server rules only to hide controls
- General rate limits are raised when `NODE_ENV=test`; the password guess limit is not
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
- **Last push:** 26 December 2026. Run `git status -sb` to see unpushed commits

## H. Deployment

- **Local:** working
- **Online:** not started, planned for phase 7
- **Variables:** listed in `server/.env.example` and `docs/DEPLOYMENT.md`
- **Open question:** whether Render asks for a payment method
- **Check in phase 7:** behind the frontend rewrite, `req.ip` may be the proxy, which would make visitors share rate limits
