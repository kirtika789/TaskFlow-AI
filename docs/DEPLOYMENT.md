# Deployment

> **Online since 28 December 2026.** Website: https://taskflow-ai-orpin.vercel.app. Backend: https://taskflow-ai-api-w466.onrender.com. Pushing to `main` redeploys both.

## Services

Free-tier details were checked on 27 December 2026. Check them again before deploying.

| Part       | Service                                                   | Known limits                                                                                         | Local alternative |
| ---------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------- |
| Frontend   | [Vercel](https://vercel.com/docs/limits)                  | Requests passed to the backend may take up to 120 seconds                                            | Vite              |
| Backend    | [Render](https://render.com/docs/free)                    | Sleeps after 15 idle minutes, takes about a minute to wake, 750 hours a month                        | Node.js           |
| PostgreSQL | [Neon](https://neon.com/faqs/free-plan-limits-and-quotas) | 1 GB, 100 compute hours a month, sleeps after 5 idle minutes                                         | PostgreSQL 18     |
| Redis      | [Upstash](https://upstash.com/docs/redis/overall/billing) | 500K commands a month                                                                                | Memurai Developer |
| AI         | [Gemini](https://aistudio.google.com/docs/pricing)        | Request limits are shown only in AI Studio. Google may use free-tier prompts to improve its products | None              |

Stop if a service asks for a payment card. It is unconfirmed whether Render does.

## Steps

Enter secrets only in the hosts' dashboards, never in Git or in a chat.

### 1. Neon (database)

1. Create a project in the Singapore region.
2. Open **Connect**, turn **Connection pooling** off, and copy the connection string. Its host name must not contain `-pooler`.

### 2. Upstash (Redis)

1. Create a Redis database in the Singapore region on the free plan.
2. Copy the connection URL that starts with `rediss://`. The REST URL does not work here.

### 3. Render (backend)

1. Choose **New**, **Blueprint**, and select this repository. Render reads `render.yaml`.
2. Enter the values it asks for:

| Variable         | Value                                               |
| ---------------- | --------------------------------------------------- |
| `DATABASE_URL`   | The Neon connection string                          |
| `REDIS_URL`      | The Upstash `rediss://` URL                         |
| `GEMINI_API_KEY` | The Google AI Studio key                            |
| `CLIENT_ORIGIN`  | `http://localhost:5173` for now; replaced in step 5 |

3. Wait for the deployment. Database migrations run at every start.
4. Open `https://<service>.onrender.com/api/health`. All three services should be `up`.

If the address is not `https://taskflow-ai-api-w466.onrender.com`, replace that address everywhere in `vercel.json` (the rewrite, and `https://` and `wss://` in the security policy), then commit and push.

### 4. Vercel (frontend)

1. Import this repository. Leave the root directory as it is; `vercel.json` contains the build settings.
2. Add the environment variable `VITE_SOCKET_URL` with the Render address, without a slash at the end.
3. Deploy and copy the public address.

### 5. Connect the two

In Render, set `CLIENT_ORIGIN` to the Vercel address, without a slash at the end. Render restarts the backend.

### 6. Check online

- Register, sign in, reload, sign out
- Open one project as two people and move a task
- Generate an AI plan
- Visitor counting: `TRUST_PROXY_HOPS` is 4 in `render.yaml`, checked online. Requests through Vercel are counted by the visitor's real address. Check it again if the hosts change.

## Design consequences

- **Direct requests to the backend:** a caller who skips Vercel can invent an address and avoid the limits per address. Wrong passwords are therefore also limited to 50 per account in 15 minutes, whatever the address.
- **Cookies:** Vercel passes `/api/*` to the backend, so the login cookie stays first-party.
- **Sockets:** they connect directly to the backend with a short-lived token.
- **Reminders:** they cannot run while the backend sleeps. They catch up when it wakes. A free uptime service can call `/api/health/live`, which does not wake the database.
- **Database URL:** the server sets the connection time zone at startup, which Neon's pooled connections may refuse.
- **Files:** Render's disk is temporary, so nothing durable may be stored there.
- **Memurai Developer** is licensed for development only and must not be used in production.

## Other backend variables

`render.yaml` sets `NODE_ENV`, `NODE_VERSION`, `APP_TIMEZONE` and a generated `JWT_SECRET`. `PORT` comes from Render. `TRUST_PROXY_HOPS`, `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` have defaults in `server/.env.example`.

## Dependency overrides

Prisma 7.10.1 pins older versions of `effect` and `mysql2` that have known security problems. The root `package.json` overrides them with fixed versions, and `npm audit` reports nothing. Prisma has not tested this combination; migrations, a fresh database and all automated tests were checked with it. Do not run `npm audit fix --force`: it installs a new major version of Prisma.
