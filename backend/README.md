# AfterHours backend

Express + TypeScript API for the AfterHours companion character Alex. PostgreSQL access is provided by Prisma 7 with the PostgreSQL adapter; responses use the Google Gemini SDK and NHK RSS feed.

## Requirements

- Node.js 24 or a compatible current LTS release
- npm
- PostgreSQL/Supabase database
- Google Gemini API key

## Install and configure

```sh
cd backend
npm ci
cp .env.example .env
```

Set these values in `.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by the backend |
| `DIRECT_URL` | Direct PostgreSQL connection string used by Prisma CLI |
| `GEMINI_API_KEY` | Google Gemini API key |
| `PORT` | HTTP port; defaults to `3000` (port `0` chooses an ephemeral port) |
| `CORS_ORIGIN` | Optional single allowed browser origin; when unset, CORS allows all origins |

Never commit `.env` or use real credentials in `.env.example`.

## Database setup

The Prisma schema is in `prisma/schema.prisma`. Generate and validate the client/schema:

```sh
npm run db:generate
npm run db:validate
```

For a database that has not yet been migrated, apply pending migrations without resetting data:

```sh
npx prisma migrate deploy
```

The life-event effects migration renames the former numeric `LifeEvent.moodEffect` column to `energyEffect` and adds a nullable enum `moodEffect`; this preserves existing numeric effects as energy changes. A separate migration adds lookup indexes. The message idempotency migration adds `MessageOperation`, a nullable operation reference on `Message`, and a unique operation/role constraint. Apply pending migrations before deploying code that accepts idempotency keys; migrations are not applied by the application. Do not use `prisma migrate reset` or `db push --force-reset` on a database with user data.

Check connectivity and create Alex if she does not already exist:

```sh
npm run db:check
npm run db:seed
```

`db:check` contacts the configured database. `db:seed` is idempotent for the Alex character; it does not create users or conversations.

## Run and verify

```sh
npm run dev          # development server with watch mode
npm run typecheck    # TypeScript check
npm test             # automated unit and HTTP route tests
npm run build        # compile to dist/
npm start            # run the compiled server
```

Tests use in-memory Prisma/service doubles and local ephemeral HTTP ports. They do not require a live database, Gemini credentials, or NHK access. Production database and provider connectivity must be checked separately with the commands above and a real API request.

## API

All IDs are UUIDs. Invalid bodies and IDs return `400`; missing resources return `404`; duplicate email returns `409`; Gemini or NHK unavailability returns `503`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Liveness response |
| `GET` | `/api/character` | Alex, friends, recent mood logs and life events |
| `POST` | `/api/users` | Create user: `{ "email": "user@example.com" }` |
| `POST` | `/api/conversations` | Create conversation: `{ "userId": "...", "characterId": "..." }` |
| `GET` | `/api/conversations/:id` | Conversation and saved message history |
| `POST` | `/api/messages` | Send `{ "conversationId": "...", "content": "..." }`; returns the user and character messages. For safe retries, send an `Idempotency-Key` header. |
| `GET` | `/api/news` | Up to 10 latest NHK articles |
| `GET` | `/api/preferences/:userId` | Read or initialize preferences |
| `PATCH` | `/api/preferences/:userId` | Update `initiativeLevel` (0–10), `humorLevel` (1–10), or `preferredTopics` |
| `POST` | `/api/preferences/:userId/reset` | Restore default preferences |
| `POST` | `/api/initiative/:conversationId` | Generate and save an initiative message |

Example:

```sh
curl -X POST http://localhost:3000/api/messages \
  -H 'content-type: application/json' \
  -H 'Idempotency-Key: 3c67d9f6-8a8b-4b9e-9cc6-00c85b18f407' \
  -d '{"conversationId":"YOUR_CONVERSATION_UUID","content":"Привет"}'
```

When Gemini is unavailable or returns an empty/invalid response, the API responds `503`; the already-saved user message remains available through `GET /api/conversations/:id`. For `POST /api/messages`, send the same `Idempotency-Key` (1–255 characters) on every retry. A key is bound to the conversation and request body: reusing it for different input returns `409`. A completed retry returns the saved messages with `200` and does not re-run generation. A still-running operation returns `202` with `Retry-After`; repeat the same POST and key to retrieve its result when complete.

Idempotency keys are stored as hashes. Generate a fresh key for each new user action and reuse it only for retries of that action. User-message creation and operation creation are atomic; mood, memory and preference changes are applied once in a transaction and recorded on the operation. Gemini is called outside database transactions. A failed operation can be retried with the same key; if the server stops while processing, the lease expires after 90 seconds and a retry resumes from the persisted stage. The generated `CHARACTER` message and completed status are committed together, so replay returns that message rather than creating another. Without an `Idempotency-Key`, requests retain legacy behavior and retries are not deduplicated. Apply the idempotency migration before sending this header to a deployment.

News failure does not block chat generation: the message flow continues without news. The standalone news endpoint responds `503` if there is no cached feed to serve.

## Behavior and architecture

- `src/routes/` defines HTTP endpoints; `src/services/` contains persistence and provider logic.
- Message, memory, preference, mood and life-event data are stored in PostgreSQL through Prisma.
- Memories are keyed by user and character, so they can be loaded in different conversations with the same character. Current extraction deliberately recognizes a small set of explicit Russian name, hobby and preference statements; corrected names replace the previous saved name.
- Mood changes from user messages are keyword-based; energy is clamped to `0–100`, and unchanged mood/energy states are not logged. Life events store a concise title and description, a target `moodEffect` (nullable), and a signed numeric `energyEffect` applied within `0–100`. Event persistence, character changes, and any resulting `MoodLog` entry use one database transaction; the log is created only when the event actually changes mood or energy.
- Message and initiative generation return a structured optional life-event candidate. Titles are generated from the specific event description and fall back to a short description-derived title when invalid. Ordinary questions and topics do not create events; candidates marked duplicate or conflicting are rejected, and normalized exact-description duplicates are rejected before persistence. Generation receives the character's saved life-event history across conversations.
- NHK articles are limited to HTTPS links on `nhk.or.jp` subdomains. The feed request has a 10-second timeout, results are cached for five minutes, and cached results are served if a later refresh fails.

## Limitations

- There is no authentication or ownership authorization. Do not expose this API as a multi-user production service until access control is added.
- CORS allows all origins unless `CORS_ORIGIN` is configured. CORS is not authentication.
- Memory and mood interpretation use deterministic Russian-language patterns and are intentionally limited; they are not general semantic understanding.
- Initiative duplicate detection is exact-text based. The in-memory RSS cache is process-local and clears on restart.
- If an AI request fails, its user message remains in history as intended; manually retrying the same POST may create another user-message row.
- Automated tests mock Prisma and external providers. They verify API/service behavior but do not validate live PostgreSQL migrations, Gemini access, or NHK availability.
