# TaskFlow AI

An AI-powered project management platform for individuals and teams: plan projects, organise work on a Kanban board, and turn an idea into reviewable tasks.

> **Live:** https://taskflow-ai-orpin.vercel.app. All planned MVP features work locally and online.

## Features

- **AI task breakdown:** describe an idea and Gemini suggests phases, tasks, priorities, estimates and dependencies. Nothing reaches the board until a person approves it.
- **Kanban board:** drag cards with a mouse, touch or the keyboard. Every move is saved in PostgreSQL.
- **Files:** attach images, PDFs and documents to tasks, up to 2 MB each.
- **Custom columns:** rename board columns or split a status into several steps.
- **Dependencies and timeline:** tasks wait for the work they depend on, shown as a Gantt chart.
- **CSV export:** download filtered tasks and every analytics table for Excel or Google Sheets.
- **Live collaboration:** changes, comments and notifications appear without a refresh, and only for people with access.
- **Teams and roles:** owner, admin, manager and member permissions, checked on the server. Members join through single-use invitation links.
- **Reminders:** one notification when a task is due soon and one when it is overdue.
- **Analytics:** progress, workload and weekly trends, calculated from the database.
- **Two themes:** Light or Dark Emerald, chosen in Settings or the account menu and remembered in the browser.
- **Calendar and search:** deadlines by month, and search from any page with Ctrl+K. Filters by team, project, person and deadline, also in comments and file names.
- **AI weekly report:** what was finished, what needs attention and what to do next. The numbers are counted from the database; only the text is written by AI.
- **Calendar link:** deadlines in Google Calendar, Outlook or Apple Calendar.
- **Workload:** the hours each team member has due, so work can be shared fairly.

## Technology

- **Frontend:** React, Vite, Tailwind CSS, React Router, Axios, dnd-kit, Recharts, Lucide
- **Backend:** Node.js, Express, Socket.IO, Zod, JWT, bcrypt
- **Data:** PostgreSQL with Prisma, Redis with ioredis
- **AI:** Google Gemini API
- **Quality:** Vitest, Supertest, ESLint, Prettier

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

Taken from the running app with demo data.

![Dashboard with project totals, next tasks and recent projects](docs/screenshots/dashboard.png)

![Dashboard in the Dark Emerald theme](docs/screenshots/dashboard-dark.png)

![Kanban board with five columns](docs/screenshots/board.png)

![AI plan with two approved tasks and one rejected](docs/screenshots/ai-review.png)

![Analytics with totals and a weekly trend](docs/screenshots/analytics.png)

<img src="docs/screenshots/mobile.png" alt="Dashboard on a phone" width="260">

## Live demo

https://taskflow-ai-orpin.vercel.app

Choose **Try the demo** on the login page to look around without signing up. Everyone sees the same sample data, which is reset once a day.

It runs on free hosting: after 15 idle minutes the first request takes about a minute. The app says so and opens by itself.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API_DOCUMENTATION.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)

## Future improvements

PDF reports, two-way calendar sync and automatic weekly reports.
