# TaskFlow AI

An AI-powered project management platform for individuals and teams: plan projects, organise work on a Kanban board, and turn an idea into reviewable tasks.

> **Status: in development.** Phases 1 to 5 of 7 (foundation, accounts and teams, projects and Kanban, AI assistant, live updates and notifications) are in place. See [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) for exactly what works today.

## Features

| Feature                                                                            | Status    |
| ---------------------------------------------------------------------------------- | --------- |
| Responsive app layout, API foundation, database schema, Redis-backed rate limiting | Available |
| Accounts, teams, roles and invitations                                             | Available |
| Projects and drag-and-drop Kanban board                                            | Available |
| AI task breakdown with review and approval                                         | Available |
| Live updates, notifications and deadline reminders                                 | Available |
| Analytics and due-date calendar                                                    | Phase 6   |
| Full testing and online deployment                                                 | Phase 7   |

## Technology

- **Frontend:** React, Vite, Tailwind CSS, React Router, Axios, dnd-kit, Lucide
- **Backend:** Node.js, Express, Socket.IO, Zod, JWT, bcrypt
- **Data:** PostgreSQL with Prisma, Redis with ioredis
- **AI:** Google Gemini API
- **Quality:** Vitest, Supertest, ESLint, Prettier

Added in a later phase: Recharts.

## Run locally

You need Node.js 22.12 or newer, PostgreSQL, and optionally Redis.

### 1. Install

```powershell
npm install
```

### 2. Create the databases

Run this in PowerShell, adjusting the path to your PostgreSQL version. It asks for the `postgres` password, then for a new `taskflow` password twice. Use letters and numbers only.

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U postgres -c "CREATE ROLE taskflow LOGIN CREATEDB" -c "CREATE DATABASE taskflow OWNER taskflow" -c "CREATE DATABASE taskflow_test OWNER taskflow" -c "\password taskflow"
```

### 3. Configure the environment

```powershell
Copy-Item server\.env.example server\.env
```

Edit `server/.env`: replace `YOUR_PASSWORD` in both database URLs and set `JWT_SECRET`. The file explains each value and is ignored by Git.

For the AI assistant, create a free key in [Google AI Studio](https://aistudio.google.com) and set `GEMINI_API_KEY`. Everything else works without it. On the free tier, Google may use prompts to improve its products.

### 4. Apply the database schema

```powershell
npm run db:deploy
```

### 5. Redis setup (optional)

The app runs without Redis; rate limits are then counted in memory. On Windows, use [Memurai Developer](https://www.memurai.com/get-memurai), which is Redis-compatible and licensed for development only. If its installer fails, unpack it without installing:

```powershell
winget download --id Memurai.MemuraiDeveloper --exact --source winget --download-directory "$env:TEMP\memurai"
$msi = (Get-ChildItem "$env:TEMP\memurai\*.msi").FullName
Start-Process msiexec.exe -Wait -ArgumentList "/a `"$msi`" /qn TARGETDIR=`"$env:LOCALAPPDATA\Memurai-portable`""
npm run redis:start
```

The unpacked version is not a Windows service. Run `npm run redis:start` after each reboot; Memurai Developer also stops itself after 10 days.

### 6. Start

```powershell
npm run dev
```

Open <http://localhost:5173>. The API runs on <http://localhost:4000>.

## Commands

| Command              | Purpose                                            |
| -------------------- | -------------------------------------------------- |
| `npm run dev`        | Start frontend and backend together                |
| `npm test`           | Run backend tests against `TEST_DATABASE_URL`      |
| `npm run lint`       | Check code quality                                 |
| `npm run build`      | Build the frontend                                 |
| `npm run db:migrate` | Create and apply a migration after a schema change |
| `npm run db:studio`  | Browse the database                                |

## Screenshots

To be added when the main features are complete.

## Live demo

Not deployed yet. Deployment is planned for phase 7.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API_DOCUMENTATION.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)

## Future improvements

External calendar sync, task dependencies, Gantt charts, file attachments, AI weekly reports, workload balancing, custom workflows, email notifications and exportable reports.
