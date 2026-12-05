# ResumeLens API

The backend of **ResumeLens**, an AI resume reviewer. It reads PDF resumes, reviews them with Google Gemini in a
background queue, and keeps track of accounts, credits and payments for the [web app](../web) and the
[Android app](../mobile).

> This service lives in the ResumeLens monorepo. For the whole project, see the [root README](../../README.md).

## Contents

- [At a glance](#at-a-glance)
- [System overview](#system-overview)
- [How a request is handled](#how-a-request-is-handled)
- [The analysis flow](#the-analysis-flow)
- [When things go wrong](#when-things-go-wrong)
- [Credits](#credits)
- [Payments](#payments)
- [Welcome credit and abuse checks](#welcome-credit-and-abuse-checks)
- [Pricing cache](#pricing-cache)
- [Background jobs](#background-jobs)
- [Data model](#data-model)
- [API reference](#api-reference)
- [Roles and permissions](#roles-and-permissions)
- [Security and privacy](#security-and-privacy)
- [Project structure](#project-structure)
- [Running locally](#running-locally)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)

## At a glance

| Area | What it uses |
| --- | --- |
| Framework | NestJS 12 on Express, TypeScript, ES modules |
| Database | PostgreSQL through Prisma 7 and its `pg` driver adapter. The schema and migrations are in [`packages/database`](../../packages/database) |
| Queue, locks, cache | Redis: BullMQ for analysis jobs, plus short-lived locks and the public pricing cache (ioredis) |
| AI | Google Gemini through the Vercel AI SDK and `@nestjs/ai`. Output is structured JSON checked against a Zod schema |
| Auth | better-auth: Google, GitHub, Google One Tap, passkeys, roles, bans, impersonation. Sessions are stored in Postgres |
| Payments | Razorpay Orders and Standard Checkout, in INR |
| Push notifications | Expo Push Service (`expo-server-sdk`), delivered through Firebase Cloud Messaging |
| Validation | Zod schemas shared with the web and mobile apps through [`@repo/validation`](../../packages/validation) |
| Scheduling | `@nestjs/schedule` for cron jobs and intervals |
| Observability | NestJS Observe for traces, logs and errors |

## System overview

The API is one Node process with three parts: the HTTP layer, the BullMQ worker that runs analyses, and a few
scheduled jobs. Web and mobile clients send the session cookie that better-auth issues at sign-in.

```mermaid
flowchart LR
    web["Web app<br/>Next.js"] -->|"HTTPS + session cookie"| http
    mobile["Android app<br/>Expo"] -->|"HTTPS + session cookie"| http

    subgraph api["ResumeLens API (NestJS)"]
        direction TB
        http["HTTP layer<br/>controllers and services"]
        worker["Analysis worker<br/>BullMQ"]
        cron["Scheduled jobs<br/>cleanup, sweeper, keep-alive"]
    end

    http --> pg[("PostgreSQL")]
    http --> redis[("Redis")]
    http --> razorpay["Razorpay"]
    worker --> redis
    worker --> pg
    worker --> gemini["Google Gemini"]
    worker --> expo["Expo Push"]
    expo --> fcm["Firebase Cloud Messaging<br/>to the phone"]
    cron --> pg
```

## How a request is handled

```mermaid
flowchart TD
    req(["Incoming request"]) --> mw["Express middleware<br/>security headers, CORS for the web origin,<br/>CSRF origin check, Cache-Control: no-store"]
    mw --> isauth{"Path starts with<br/>/api/auth?"}
    isauth -->|yes| ba["better-auth handler<br/>sign-in, sessions, passkeys, admin actions"]
    isauth -->|no| g1["Auth guard<br/>loads the session, 401 unless the route allows anonymous access"]
    g1 --> g2["Rate-limit guard<br/>counted per user, or per IP when signed out"]
    g2 --> g3["Role and permission checks<br/>admin routes only"]
    g3 --> pipe["Validation pipe<br/>Zod schema from @repo/validation"]
    pipe --> ctrl["Controller, then service<br/>Prisma, Redis, the queue"]
    ctrl --> wrap["Response interceptor<br/>wraps every result in the same envelope"]
```

Every successful response has the same shape, so the clients read `data` the same way everywhere:

```json
{ "statusCode": 200, "success": true, "message": "success", "data": { } }
```

Errors use NestJS's normal error body, with a `message` written for the end user.

## The analysis flow

This is the core of the service. A resume is uploaded once, and then any number of analyses can run on it. An
analysis is one of three types:

| Type | Cost (default) | What it returns |
| --- | --- | --- |
| `PREVIEW` | free, 3 per day | Score, the 3 most important problems, and counts of what a full review would add |
| `FULL` | 1 credit | Score, up to 12 problems, feedback per section, keywords found and missing, rewritten bullet points |
| `JOB_MATCH` | 2 credits | Everything in `FULL`, scored against a pasted job description, plus a match percentage and the gaps to close |

Superadmins can change the costs from the admin panel without a deploy.

```mermaid
flowchart TD
    A["1. Upload a PDF<br/>POST /api/uploads/upload"] --> B{"Is it a usable PDF?<br/>3 MB or less, 3 pages or less,<br/>real text, no password"}
    B -->|no| B1["400 or 422 with the reason"]
    B -->|yes| C["Extract the text with unpdf<br/>hash it with SHA-256<br/>save the Resume, which expires in 7 days"]
    C --> D["2. Start an analysis<br/>POST /api/analyses"]
    D --> E{"Same resume and type<br/>already analysed?"}
    E -->|yes| E1["Return the existing analysis<br/>no new charge"]
    E -->|no| F{"Enough credits?<br/>For a preview: under the daily limit"}
    F -->|no| F1["402 Payment Required<br/>or 429 for previews"]
    F -->|yes| G["One database transaction<br/>take the credits, create the Analysis as QUEUED,<br/>write a ledger entry"]
    G --> H["Add a job to the BullMQ queue<br/>job id = analysis id"]
    H --> I["3. The worker picks up the job<br/>status RUNNING"]
    I --> J{"Gemini returns JSON<br/>that matches the schema?"}
    J -->|yes| K["Save the report and score<br/>status SUCCEEDED"]
    J -->|"no, after retries and the fallback model"| L["Status FAILED<br/>credits refunded"]
    K --> M["Push notification to the user's phones"]
    L --> M
    K -.-> N["4. Clients poll GET /api/analyses/:id<br/>until it has finished"]
    L -.-> N
```

The same flow over time:

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (web or app)
    participant API as API (HTTP)
    participant DB as PostgreSQL
    participant Q as Redis (BullMQ)
    participant W as Worker
    participant AI as Gemini

    C->>API: POST /api/analyses
    API->>DB: Transaction: take credits, create Analysis (QUEUED), add ledger row
    API->>Q: Add job "analyze" with jobId = analysis id
    API-->>C: 201 Created, status QUEUED
    loop Every 2 s for the first 30 s, then every 5 s
        C->>API: GET /api/analyses/:id
        API-->>C: Current status
    end
    Q->>W: Hand over the job
    W->>DB: status = RUNNING
    W->>AI: Resume text, instructions and the JSON schema
    AI-->>W: Structured review
    W->>DB: Save report, score, model, token usage, status = SUCCEEDED
    W-->>C: Push notification (Android)
    C->>API: GET /api/analyses/:id
    API-->>C: SUCCEEDED, with the report
```

### Analysis status

```mermaid
stateDiagram-v2
    [*] --> QUEUED: credits taken, job added
    QUEUED --> RUNNING: a worker starts it
    RUNNING --> SUCCEEDED: report saved
    RUNNING --> FAILED: AI unavailable, bad output twice, or text expired
    QUEUED --> FAILED: the job could not be queued
    SUCCEEDED --> [*]
    FAILED --> [*]: credits refunded, exactly once
```

### Why a queue

A Gemini call takes from a few seconds to over a minute. Running it inside the HTTP request would tie up a connection,
break on a client timeout, and lose the work if the server restarted. Instead, the request only reserves credits and
adds a job to Redis, then answers at once. The worker runs up to 3 analyses at a time, retries failures with a delay,
and a crashed job is picked up again by the next worker.

### The AI step

- **Two model tiers.** Previews use a light, fast Gemini model. Full reviews and job matches use a stronger model with
  a 60-second timeout. If that model fails, a lighter fallback model answers instead and the report is marked as a
  "quick review". The user then gets half of the credits back.
- **Structured output.** The model must return JSON that matches a Zod schema (`fullResultSchema` and
  `previewResultSchema` in `@repo/validation`). Scores are clamped to 0 to 100 and every list is capped at a fixed
  length before anything is saved.
- **Prompt injection.** The resume and the job description are fenced inside `<resume>` and `<job_description>` tags,
  and any copy of those tags inside the text is removed first. The instructions tell the model that the fenced text
  is data. A resume that tries to give the model instructions is reported back as a high-severity problem.
- **Dates.** The prompt starts with today's date (India time), so the model doesn't flag recent dates or expected
  graduation dates as mistakes.
- **Repeat runs.** Each analysis is keyed by (user, type, hash of the input, prompt version). Running the same resume
  twice returns the first result and charges nothing. Changing the prompt version allows fresh runs.

## When things go wrong

| What goes wrong | What the API does |
| --- | --- |
| Gemini is slow or returns an error | The AI layer retries, then tries the fallback model. If the fallback answers, the user gets a quick review and half the credits back |
| Both models fail | The job fails at once (the AI layer has already retried). The analysis is `FAILED` and the credits are refunded |
| The model returns JSON that doesn't match the schema | BullMQ runs the job once more after 15 seconds. If it fails again, the analysis fails and the credits are refunded |
| Redis is down when an analysis starts | The credits are refunded at once and the client gets a 503 asking to try again |
| The process crashes in the middle of a job | BullMQ notices the job has stalled and puts it back in the queue within 5 minutes |
| A job never reaches the queue | Every 5 minutes, a sweeper re-adds analyses that have been `QUEUED` for over 10 minutes. The job id is the analysis id, so a job can't be added twice |
| The same request arrives twice at the same moment | A unique index on the analysis key lets one of them win. The other returns the winner's analysis, so the user pays once |
| The worker and the refund logic both try to close an analysis | Only a row that is still `QUEUED` or `RUNNING` can be marked `FAILED`, and the ledger allows one refund per analysis |
| The resume text expired before the job ran | The analysis fails with `TEXT_EXPIRED` and the credits are refunded |

## Credits

Credits are an integer balance per user. Every change to a balance is written to the `credit_transaction` ledger in
the same database transaction, so the history always adds up to the balance.

```mermaid
flowchart LR
    welcome["Welcome credit<br/>+1, once per person"] --> bal[("Credit balance")]
    purchase["Razorpay purchase<br/>+5, +15 or +40"] --> bal
    refund["Refund<br/>failed or quick analysis"] --> bal
    grant["Admin grant"] --> bal
    bal --> full["Full analysis<br/>-1"]
    bal --> match["Job match<br/>-2"]
    bal --> revoke["Admin revoke"]
```

- Credits are taken with one conditional update (`balance = balance - cost WHERE balance >= cost`). Two requests at
  the same time can never take the balance below zero.
- The ledger has a unique key on (analysis, reason). An analysis can be charged once and refunded once, however many
  times the refund code runs.
- Pack sizes and prices above are the defaults. Superadmins can edit them, and every edit is written to the audit log.

## Payments

Credits are sold in packs through Razorpay. The price always comes from the database, never from the client.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant API as API
    participant RP as Razorpay
    participant DB as PostgreSQL

    B->>API: POST /api/payments/orders with a pack id
    API->>API: Per-user Redis lock (stops double clicks)
    API->>RP: Create an order for the pack's price
    API->>DB: Save Payment as PENDING
    API-->>B: Order id, amount, public key
    B->>RP: Razorpay Checkout (the user pays)
    RP-->>B: Payment id and signature
    B->>API: POST /api/payments/verify
    API->>API: Check the HMAC-SHA256 signature in constant time
    API->>RP: Fetch the payment, capture it if it is only authorized
    API->>DB: One transaction: PENDING to PAID, add credits, add ledger row
    API-->>B: Paid
```

- **Signature.** Razorpay signs `order_id|payment_id` with the account's secret key. A matching signature proves that
  this payment belongs to this order.
- **Capture.** A signature only proves the bank put the money on hold. The API fetches the payment, checks the
  order, amount and currency, and captures it if needed. Credits are added only once the money is captured.
- **Exactly once.** The switch from `PENDING` to `PAID` is a conditional update, and the ledger has a unique key on
  the payment. Two verify calls at once add the credits once.
- **Closed tab.** If a user pays and closes the tab before the verify call, the next order for the same pack notices
  that the earlier order was paid and adds those credits first.

## Welcome credit and abuse checks

New users can claim one free credit. Because free credits attract fake accounts, the claim runs several checks at
once. It is refused if any of them fires.

```mermaid
flowchart TD
    start["POST /api/credits/welcome"] --> claimed{"Already claimed?"}
    claimed -->|yes| c409["409 Conflict"]
    claimed -->|no| checks["Run the checks in parallel"]
    checks --> s1["This Google or GitHub identity<br/>claimed before?"]
    checks --> s2["This device cookie<br/>used by another account?"]
    checks --> s3["IP in a known datacenter<br/>or VPN range?"]
    checks --> s4["GitHub account younger<br/>than 30 days?"]
    checks --> s5["Network over its daily limit?<br/>2 per IPv6 /64, 10 per IPv4 address"]
    checks --> s6["Today's global cap reached?"]
    s1 & s2 & s3 & s4 & s5 & s6 --> any{"Any check fired?"}
    any -->|yes| deny["403 with the most useful reason"]
    any -->|no| grant["One transaction:<br/>welcome claim, +1 credit, ledger row"]
```

- IP addresses, device ids and account ids are stored only as HMAC-SHA256 hashes with a server secret, never in
  plain form.
- IPv6 is grouped by its `/64` block, because Indian mobile networks give each phone a whole `/64`. IPv4 gets a much
  higher limit, because carrier-grade NAT puts many homes behind one address.
- The datacenter and VPN ranges are downloaded once a day into Node's `BlockList`, so a lookup costs no network call.
- Admins see accounts that share a hashed IP, a device or the same resume on the admin panel's abuse page.

## Pricing cache

`GET /api/pricing` is public and is read on every visit to the landing page, so it is cached in Redis.

- The cache key includes a version number (`pricing:public:v1:<version>`). When an admin changes a price, the API
  increments `pricing:version`, so every server starts using a new key at once. The old entries expire by themselves.
- Each Redis call has a 250 ms time limit. If Redis is slow or down, the API reads from Postgres instead of failing.
- If many requests miss the cache at the same moment, only one of them per server loads from the database. The
  others wait for its result.
- Price edits run in a `SERIALIZABLE` transaction that is retried on a write conflict, so rules like "at least one
  pack stays on sale" hold even when two admins save at the same time.

## Background jobs

| Job | Runs | What it does |
| --- | --- | --- |
| Analysis worker | Whenever a job is queued (3 at a time) | Runs the AI review and saves the result. See [the analysis flow](#the-analysis-flow) |
| Stuck-analysis sweeper | Every 5 minutes | Re-queues analyses that have been `QUEUED` for more than 10 minutes |
| Resume text cleanup | Every hour | Erases the text of resumes past their 7-day retention, in batches of 500. It skips resumes with an analysis still running. The row stays, so history still shows the file name and score |
| IP list refresh | Once a day | Reloads the datacenter and VPN IP ranges used by the welcome-credit check |
| Keep-alive ping | Every 10 minutes | Calls `/api/health` on the public URL, so a free hosting plan doesn't put the API to sleep |

The worker is tuned for hosted Redis, which bills per command. An idle worker waits up to 5 minutes for work (a new
job still wakes it at once), and stalled jobs are checked every 5 minutes instead of every 30 seconds.

## Data model

The main tables and how they relate (better-auth's `verification` and `rateLimit` tables are left out):

```mermaid
erDiagram
    USER ||--o| CREDIT : has
    USER ||--o{ RESUME : uploads
    USER ||--o{ ANALYSIS : runs
    RESUME ||--o{ ANALYSIS : "is reviewed in"
    USER ||--o{ CREDIT_TRANSACTION : "has ledger rows"
    ANALYSIS |o--o{ CREDIT_TRANSACTION : "charged or refunded by"
    PAYMENT |o--o| CREDIT_TRANSACTION : "adds credits through"
    USER |o--o{ PAYMENT : makes
    USER |o--o| WELCOME_CLAIM : claims
    USER ||--o{ PUSH_TOKEN : registers
    USER ||--o{ SESSION : "signs in with"
    USER ||--o{ ACCOUNT : "links Google or GitHub"
    USER ||--o{ PASSKEY : owns
    USER |o--o{ AUDIT_LOG : "acts in"
```

`PACK_PRICE` and `ANALYSIS_PRICE` hold the editable prices. All ids are UUIDv7, so they sort by creation time. Rules
that must never break are enforced by the database rather than by code alone:

| Constraint | Why |
| --- | --- |
| `resume (userId, contentHash)` unique | Uploading the same resume again updates one row instead of making copies |
| `analysis (userId, type, inputHash, promptVersion)` unique | The same analysis can't be created or charged twice |
| `credit_transaction (analysisId, reason)` unique | An analysis is charged once and refunded once |
| `credit_transaction.paymentId` unique | A payment adds its credits once |
| `welcome_claim.userId` unique | One welcome credit per user |
| `welcome_claim.identityHashes` GIN index | "Has any of these identities claimed before?" uses an index instead of scanning every claim |

## API reference

All routes start with `/api`. Routes need a signed-in session unless marked public. Limits are per user (or per IP
when signed out). Every route also has a global limit of 10 requests per second, 50 per 10 seconds and 200 per minute.

### Public

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check. Doesn't touch the database or Redis |
| `GET` | `/api/pricing` | Credit packs on sale and the cost of each analysis type (cached) |
| `*` | `/api/auth/*` | better-auth: social sign-in, One Tap, passkeys, sessions, linked accounts, account deletion, admin actions |

### Signed in

| Method | Path | Limit | What it does |
| --- | --- | --- | --- |
| `POST` | `/api/uploads/upload` | 5 / min | Upload a PDF as multipart field `file`. Returns the resume id |
| `DELETE` | `/api/resumes` | 3 / min | Delete all of the user's resumes and their analyses. 409 while an analysis is running |
| `POST` | `/api/analyses` | 10 / min | Start an analysis: `{ resumeId, type, jobTitle?, jobDescription? }` |
| `GET` | `/api/analyses` | | History, paged, with filters by type and status, search by file name, and sorting |
| `GET` | `/api/analyses/:id` | | One analysis: status, progress, and the report once it has finished |
| `GET` | `/api/credits` | | Balance, and whether the welcome credit was claimed |
| `GET` | `/api/credits/transactions` | | The credit ledger, newest first, with cursor paging |
| `POST` | `/api/credits/welcome` | 5 / min | Claim the welcome credit |
| `POST` | `/api/payments/orders` | 10 / min | Create (or reuse) a Razorpay order for a pack |
| `POST` | `/api/payments/verify` | 10 / min | Confirm a payment and add its credits |
| `POST` | `/api/push-tokens` | 10 / min | Register this phone's Expo push token |
| `DELETE` | `/api/push-tokens` | 10 / min | Remove a push token (on sign-out) |

### Admin

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/admin/stats` | admin, superadmin | Analyses this month, number of abuse signals |
| `GET` | `/api/admin/users/:id` | admin, superadmin | A user's balance, recent ledger and analyses |
| `POST` | `/api/admin/credits/adjust` | superadmin | Grant or revoke credits, with a note. Written to the audit log |
| `GET` | `/api/admin/audit` | admin, superadmin | The newest 500 audit log entries |
| `GET` | `/api/admin/abuse` | admin, superadmin | Groups of accounts sharing an IP, a device or a resume |
| `GET` | `/api/admin/pricing` | admin, superadmin | All packs, including those not on sale |
| `PUT` | `/api/admin/pricing/packs/:id` | superadmin | Edit a pack |
| `PUT` | `/api/admin/pricing/costs` | superadmin | Edit what each analysis type costs |

Bans, role changes, impersonation, session revocation and user deletion go through better-auth's admin endpoints
under `/api/auth/admin/*`. A hook after each of them writes an audit log entry.

## Roles and permissions

Roles are defined once in [`@repo/permission`](../../packages/permission) and shared with the web app, so the admin UI
hides exactly what the API would refuse.

| Permission | regular | admin | superadmin |
| --- | :---: | :---: | :---: |
| List, view and ban users | | ✓ | ✓ |
| List and revoke sessions | | ✓ | ✓ |
| View any user's analyses | | ✓ | ✓ |
| Change roles, impersonate, delete users | | | ✓ |
| Grant and revoke credits | | | ✓ |
| Edit pricing | | | ✓ |

## Security and privacy

- **Sessions** are httpOnly cookies issued by better-auth. They last 7 days and are renewed once a day while in use.
- **CORS** allows only the web app's origin. **CSRF** protection checks the `Origin` of state-changing requests.
  Security headers are set on every response, and responses are never cached (`Cache-Control: no-store`).
- **Bots:** Cloudflare Turnstile is required for social sign-in.
- **Account linking** only joins a Google or GitHub account to an existing user when the provider says the email is
  verified, so nobody can take over an account with an unconfirmed email.
- **Uploads:** the file type is checked from its bytes, not its name. Size, page count and text length are limited,
  parsing has a 10-second timeout, and at most 4 PDFs are parsed at once. File names that use Unicode direction
  characters to disguise their extension are refused, and each user can run one upload at a time.
- **Payments:** amounts come from the database, signatures are compared in constant time, and credits wait until
  the money is captured.
- **Resume privacy:** resume text is kept for 7 days and then erased. A user can delete all their resumes at any time.
  Push notifications contain only the analysis type and score, never resume content or file names.
- **Abuse data** is stored as keyed hashes only.
- **Admin actions** are written to an audit log with who did what, to whom, and when.
- **Configuration** is validated with Zod at startup. The API refuses to start with a missing or invalid variable and
  lists every problem.

## Project structure

```text
apps/api/src
├── main.ts                      Bootstrap: security headers, CORS, CSRF, /api prefix, validation pipe
├── app.module.ts                Wires every module: config, auth, rate limits, BullMQ, schedule, Observe
├── config/
│   ├── env.ts                   Zod schema for the environment, checked at startup
│   └── configuration.ts         Typed config object, including Redis options from REDIS_URL
├── common/
│   ├── auth/                    better-auth setup (providers, plugins, hooks) and roles
│   ├── prisma/                  PrismaService, with a retrying SERIALIZABLE transaction helper
│   ├── redis/                   Shared ioredis client
│   ├── throttler/               Rate limits, counted per user or per IP
│   ├── risk/                    IP normalising and the datacenter / VPN IP list
│   ├── audit/                   Builds audit log entries
│   └── middleware/              Cache-Control: no-store
├── uploads/                     PDF upload, checks and text extraction
├── resumes/                     Delete all resumes; hourly text cleanup
├── analyses/
│   ├── analyses.service.ts      Start (charge + enqueue), list, get, stuck-job sweeper
│   ├── analysis.processor.ts    BullMQ worker: runs jobs, refunds on final failure
│   ├── analysis-runner.service.ts  One analysis from QUEUED to SUCCEEDED or FAILED
│   ├── resume-analyzer.service.ts  Calls Gemini and shapes the report
│   ├── prompts.ts               Instructions and prompt building
│   └── analysis.constants.ts    Queue name, retry and worker settings
├── credits/                     Balance, ledger, welcome credit with abuse checks
├── payments/                    Razorpay orders, verification, capture
├── pricing/                     Public and admin pricing, Redis cache
├── push/                        Push token registry and Expo push sending
├── admin/                       Admin stats, user overview, credit adjustments, audit log, abuse signals
├── health/                      Health endpoint and keep-alive ping
└── utils/transform.interceptor.ts  The response envelope
```

## Running locally

You need Node 24 or later, pnpm, and Docker. Run these from the repository root.

```bash
# 1. Start Postgres 18 and Redis 7
docker compose up -d

# 2. Install dependencies
pnpm install

# 3. Create the env files (see the table below)
#    packages/database/.env needs DATABASE_URL
#    apps/api/.env needs everything marked "required"

# 4. Create the tables. This also inserts the default prices.
pnpm --filter @repo/database db:deploy

# 5. Start the API. Turborepo builds the shared packages first.
pnpm exec turbo dev --filter=api
```

The API listens on `http://localhost:8080` and every route is under `/api`. Check it with
`curl http://localhost:8080/api/health`.

The Redis in `compose.yml` runs with `maxmemory-policy noeviction` and append-only persistence. BullMQ needs both:
Redis must never delete queue data to free memory.

## Environment variables

Set these in `apps/api/.env`. The API checks them at startup.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `FRONTEND_URL` | yes | The web app's origin. Used for CORS, CSRF, auth redirects and the passkey domain |
| `BETTER_AUTH_URL` | yes | The API's public URL |
| `BETTER_AUTH_SECRET` | yes | At least 32 characters. Signs sessions |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | yes | Google sign-in and One Tap |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | yes | GitHub sign-in |
| `TURNSTILE_SECRET_KEY` | yes | Cloudflare Turnstile. Cloudflare publishes test keys for local use |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | yes | Razorpay API keys (use test mode keys locally) |
| `RISK_HASH_SECRET` | yes | At least 32 characters. Key for hashing IPs, devices and identities |
| `REDIS_URL` | one of these | For example `rediss://...` for hosted Redis. `rediss://` turns on TLS |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | one of these | For the local Redis from `compose.yml` |
| `GEMINI_API_KEY` | for analyses | Without it, analyses fail with `AI_NOT_CONFIGURED` and refund their credits |
| `GEMINI_MODEL_PREVIEW`, `GEMINI_MODEL_FULL`, `GEMINI_MODEL_FALLBACK` | no | Model names, with sensible defaults |
| `PORT` | no | Defaults to `8080` |
| `NODE_ENV` | no | `development`, `production` or `test` |
| `TRUST_PROXY` | in production | Set it when the API runs behind a proxy or load balancer, for example `1` |
| `CLIENT_IP_HEADER` | no | A header holding the real client IP, if your host sets one |
| `COOKIE_DOMAIN` | no | Share the session cookie across subdomains |
| `PASSKEY_ANDROID_ORIGINS` | no | Comma-separated `android:apk-key-hash:...` values, so passkeys work in the Android app |
| `EXPO_ACCESS_TOKEN` | no | For Expo push, if enhanced push security is turned on |
| `KEEP_ALIVE_URL` | no | The API's own public URL, pinged every 10 minutes |
| `RETENTION_DAYS` | no | How long resume text is kept. Defaults to `7` |
| `WELCOME_DAILY_CAP` | no | Welcome credits that can be claimed per day. Defaults to `200` |
| `QUEUE_PREFIX` | no | BullMQ key prefix, so environments can share one Redis. Defaults to `bull` |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | no | NestJS Observe keys |

## Scripts

Run them with `pnpm --filter api <script>`.

| Script | What it does |
| --- | --- |
| `dev` | Start in watch mode with `.env` loaded |
| `build` | Compile to `dist/` |
| `start:prod` | Run the compiled build |
| `lint` | Type-aware lint with oxlint |
| `test` | Unit tests with Vitest |
| `test:e2e` | End-to-end tests with Vitest |
