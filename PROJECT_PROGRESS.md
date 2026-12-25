# Project progress

Read this first in every session, then check `git status` and open only the files needed for the next task. Last updated: 25 December 2026.

## A. Overview

- **Project:** TaskFlow AI, an AI-powered project management platform
- **Goal:** a functional, secure SaaS app for technical interviews and a portfolio
- **Stack:** React, Vite, Tailwind CSS; Express, Prisma 7.10.1, PostgreSQL 18; Redis; later Socket.IO, Gemini, Recharts, dnd-kit
- **Stage:** phase 1 of 7 complete. Next: phase 2, authentication and teams

## B. Completed work

- **Repository:** npm workspaces, ESLint, Prettier, Git
- **Backend:** environment validation, Prisma and Redis clients, central errors, rate limiting, health route, graceful shutdown
- **Database:** 12 models in migration `20261225000000_init`, applied to `taskflow` and `taskflow_test`
- **API:** `GET /api/health`
- **Frontend:** responsive layout, mobile menu, status dashboard, 404 page, "Not built yet" pages for later phases
- **Tests:** 13 automated, in `server/tests/`

Key files: `server/src/app.js`, `server/prisma/schema.prisma`, `client/src/App.jsx`, `client/src/navigation.js`

## C. Current status

- **Working:** everything in section B
- **Partial:** Redis is used for rate limiting only. Caching and the Socket.IO adapter come in phases 5 and 6
- **Not implemented:** accounts, teams, projects, tasks, AI, live updates, notifications, analytics, calendar
- **Known bugs:** none
- **Testing:** see `docs/TESTING.md`

## D. Next tasks

1. Register, login, logout and current user, with bcrypt and a JWT in an httpOnly cookie
2. Auth middleware, stricter login rate limit, protected frontend routes
3. Profile and password change (increment `User.tokenVersion`)
4. Teams, members and roles, with permission checks on the backend
5. Hashed, expiring invitation links that the inviter copies and shares
6. Tests for every permission rule

Phase 3 depends on team permissions. Phase 4 needs a Gemini API key.

## E. Technical decisions

- Responses are `{ data }` or `{ error: { code, message, details? } }`
- Throw helpers from `server/src/lib/errors.js`; never send errors from routes
- Emails are stored in lower case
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
- **Remote:** none yet. The repository URL is needed from the owner
- **Last push:** never

## H. Deployment

- **Local:** working
- **Online:** not started, planned for phase 7
- **Variables:** listed in `server/.env.example` and `docs/DEPLOYMENT.md`
- **Open question:** whether Render asks for a payment method
