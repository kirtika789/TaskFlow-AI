# Deployment

> **Not deployed yet.** This is the plan for phase 7. Nothing here has been carried out or tested online.

## Planned services

Free-tier details were checked on 25 December 2026. Check them again before deploying.

| Part       | Service                                                   | Known limits                                                                                         | Local alternative |
| ---------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------- |
| Frontend   | Vercel                                                    | To be confirmed                                                                                      | Vite              |
| Backend    | [Render](https://render.com/docs/free)                    | Sleeps after 15 idle minutes, takes about a minute to wake, 750 hours a month                        | Node.js           |
| PostgreSQL | [Neon](https://neon.com/pricing)                          | 1 GB per project, no card required                                                                   | PostgreSQL 18     |
| Redis      | [Upstash](https://upstash.com/docs/redis/overall/billing) | 500K commands a month                                                                                | Memurai Developer |
| AI         | [Gemini](https://aistudio.google.com/docs/pricing)        | Request limits are shown only in AI Studio. Google may use free-tier prompts to improve its products | None              |

Render's documentation does not say whether a payment method is needed to create a free service. Stop and check if it asks for one.

## Design consequences

- **Cookies:** the frontend host rewrites `/api/*` to the backend, so the login cookie stays first-party.
- **Sockets:** they connect directly to the backend with a short-lived token. Set `VITE_SOCKET_URL` to the backend URL when building the frontend.
- **Reminders:** they cannot run while the backend sleeps. They catch up as soon as anything wakes it, so a free uptime service that calls `/api/health` once or more a day is enough.
- **Database URL:** use Neon's direct connection string, not the pooled one. The server sets the connection time zone at startup, which poolers may refuse.
- **AI requests:** they can take over a minute, so check the time limit of the frontend host's rewrite.
- **Files:** Render's disk is temporary, so nothing durable may be stored there.
- **Memurai Developer** is licensed for development only and must not be used in production.

## Backend environment variables

| Variable                | Production value                               |
| ----------------------- | ---------------------------------------------- |
| `NODE_ENV`              | `production`                                   |
| `PORT`                  | Set by the host                                |
| `CLIENT_ORIGIN`         | The public frontend URL                        |
| `DATABASE_URL`          | Neon connection string                         |
| `REDIS_URL`             | Upstash `rediss://` URL                        |
| `APP_TIMEZONE`          | For example `Asia/Kolkata` (the default)       |
| `JWT_SECRET`            | A new random value, different from development |
| `GEMINI_API_KEY`        | Google AI Studio key                           |
| `GEMINI_MODEL`          | `gemini-3.8-flash`                             |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.6-flash`                             |

Enter these in the host's dashboard. Never commit them.
