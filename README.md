# ResumeLens

**Know what recruiters actually see in your resume.**

ResumeLens is an AI resume reviewer for students and early-career developers in India. Upload a PDF resume and get
a score, the problems that matter most, feedback on each section, missing keywords and rewritten bullet points. Paste
a job description to see how well the resume fits that role.

This repository holds the whole product: a NestJS API, a Next.js website, an Android app built with Expo, and the
packages they share.

![ResumeLens landing page](screenshots/web/web-landing.png)

<table>
  <tr>
    <td width="70%"><img src="screenshots/web/web-pricing.png" alt="Pricing: Starter, Standard and Pro credit packs"></td>
    <td width="15%"><img src="screenshots/mobile/mobile-landing.jpeg" alt="Android app welcome screen"></td>
    <td width="15%"><img src="screenshots/mobile/mobile-auth-options.jpeg" alt="Android app sign-in sheet"></td>
  </tr>
</table>

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Shared packages](#shared-packages)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Deployment](#deployment)
- [More documentation](#more-documentation)

## Features

**For job seekers**

- **Free preview:** a score and the 3 most important problems, 3 times a day, at no cost.
- **Full analysis:** up to 12 problems ranked by severity, feedback for each resume section, keywords found and
  missing, and rewrites of the weakest bullet points. Rewrites never invent numbers or experience.
- **Job match:** everything in a full analysis, scored against a pasted job description, plus a match percentage
  and the requirements the resume doesn't show yet.
- **History:** every analysis with search, filters and sorting.
- **Credits:** pay once for a pack of credits through Razorpay (UPI, cards, net banking). Credits never expire, and
  failed analyses are refunded automatically.
- **Sign in without passwords:** Google, GitHub, Google One Tap, or a passkey.
- **Android app:** upload, analyse and read reports on the phone, with a push notification when a review is ready.
- **Privacy:** resume text is erased after 7 days, and users can delete all their resumes or their account at any
  time.

**For the team running it**

- **Admin panel:** users, bans, roles, impersonation, session revocation, credit grants, an audit log of every admin
  action, and abuse signals (accounts sharing an IP, a device or the same resume).
- **Editable pricing:** pack prices and analysis costs change from the admin panel, with no deploy.
- **Abuse protection:** CAPTCHA on sign-in, per-user rate limits, and several checks on the free welcome credit.

## How it works

```mermaid
flowchart LR
    user(["Job seeker"]) --> web["Website<br/>Next.js"]
    user --> app["Android app<br/>Expo"]
    web --> api["API<br/>NestJS"]
    app --> api
    api --> pg[("PostgreSQL<br/>users, resumes, analyses, credits")]
    api --> redis[("Redis<br/>job queue, locks, cache")]
    redis --> worker["Analysis worker<br/>BullMQ"]
    worker --> gemini["Google Gemini"]
    worker --> pg
    worker --> push["Expo Push"]
    push --> app
    api --> razorpay["Razorpay"]
```

1. The user uploads a PDF. The API checks it, extracts the text and stores it for 7 days.
2. The user starts an analysis. The API takes the credits and puts a job on a Redis queue, then answers at once.
3. A background worker sends the resume text to Gemini, which must answer with JSON that matches a fixed schema.
   The worker saves the report. If anything fails for good, the credits go back automatically.
4. The website and the app check the analysis status every few seconds and show the report when it's ready. The
   Android app also gets a push notification.

The [API README](apps/api/README.md) explains each step with diagrams, including retries, refunds, payments and the
abuse checks.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Monorepo | Turborepo, pnpm workspaces, TypeScript everywhere |
| API | NestJS 12, Prisma 7, PostgreSQL, Redis, BullMQ, better-auth, Vercel AI SDK with `@nestjs/ai` (Google Gemini), Razorpay, Expo Server SDK, Zod |
| Website | Next.js 16 (App Router, Cache Components, React Compiler), React 19, Tailwind CSS 4, shadcn/ui on Base UI, TanStack Query and Table, Motion, Recharts |
| Android app | Expo SDK 58, React Native 0.88, Expo Router, TanStack Query, Reanimated, expo-notifications, SecureStore |
| Auth | better-auth (social sign-in, One Tap, passkeys, roles), Cloudflare Turnstile |
| Local services | Docker Compose: Postgres 18 and Redis 7 |

## Repository structure

```text
resume-analyzer/
├── apps/
│   ├── api/                         NestJS backend: REST API, background worker, scheduled jobs
│   │   └── src/
│   │       ├── main.ts              Bootstrap: security headers, CORS, CSRF, /api prefix
│   │       ├── app.module.ts        Wires all modules together
│   │       ├── config/              Environment schema (Zod) and typed config
│   │       ├── common/              Auth setup, Prisma, Redis, rate limiting, IP checks, audit helpers
│   │       ├── uploads/             PDF upload, checks and text extraction
│   │       ├── resumes/             Delete resumes; hourly cleanup of expired resume text
│   │       ├── analyses/            Start and read analyses, BullMQ worker, Gemini prompts
│   │       ├── credits/             Balance, ledger, welcome credit with abuse checks
│   │       ├── payments/            Razorpay orders and payment verification
│   │       ├── pricing/             Public and admin pricing, Redis cache
│   │       ├── push/                Push tokens and sending notifications
│   │       ├── admin/               Stats, user overview, credit adjustments, audit log, abuse signals
│   │       └── health/              Health check and keep-alive ping
│   │
│   ├── web/                         Next.js website
│   │   ├── app/
│   │   │   ├── (marketing)/         Landing page, contact, privacy, terms, refund policy
│   │   │   ├── (app)/               Signed-in area: dashboard, analyze, analyses/[id], history, credits, settings
│   │   │   └── (admin)/admin/       Admin panel: overview, users, pricing, audit log, abuse
│   │   ├── components/              UI grouped by area (home, analyze, analysis, admin, settings, ui, ...)
│   │   ├── lib/                     API clients, auth client, TanStack Query options, server actions
│   │   ├── constants/               Brand, pricing, admin and API constants
│   │   ├── provider/                Theme and TanStack Query providers
│   │   └── public/.well-known/      assetlinks.json, so passkeys work in the Android app
│   │
│   └── mobile/                      Expo / React Native Android app
│       ├── src/app/                 Expo Router screens: sign-in, tabs (home, analyze, history, settings), analysis/[id]
│       ├── src/components/          UI kit (button, card, sheet, score ring), report, resume picker
│       ├── src/lib/                 API client, auth client, queries, push registration
│       ├── src/theme/               Colours and fonts matching the website
│       └── plugins/                 Expo config plugin for local release signing
│
├── packages/
│   ├── database/                    Prisma schema, migrations, generated client, sample-data seed
│   ├── validation/                  Zod schemas and limits shared by the API, website and app
│   ├── permission/                  Roles and permissions shared by the API and website
│   ├── ui/                          Starter React component library (not used by the apps yet)
│   ├── eslint-config/               Shared ESLint configs
│   └── typescript-config/           Shared tsconfig files
│
├── screenshots/                     Images used in these READMEs
├── compose.yml                      Postgres 18 and Redis 7 for local development
├── turbo.json                       Turborepo task pipeline
├── pnpm-workspace.yaml              Workspace packages and allowed install scripts
└── .env.example                     Example database URL
```

## Shared packages

The apps never copy rules from each other. Anything two of them must agree on lives in a package.

| Package | Used by | What it holds |
| --- | --- | --- |
| [`@repo/database`](packages/database) | API | The Prisma schema (users, resumes, analyses, credit ledger, payments, prices, audit log, push tokens), migrations, and the generated client |
| [`@repo/validation`](packages/validation) | API, web, mobile | Zod schemas for every request body and query, the AI report schemas, and shared limits such as the 3 MB upload size and 3 free previews a day. The API validates with them, and the clients use them for forms and types |
| [`@repo/permission`](packages/permission) | API, web | The `regular`, `admin` and `superadmin` roles and what each may do. The API enforces them, and the web hides what a role can't use |
| `@repo/typescript-config`, `@repo/eslint-config` | all | Shared compiler and lint settings |

## Getting started

### Prerequisites

- Node.js 24 or later
- pnpm 11 (`corepack enable` sets it up from `package.json`)
- Docker, for Postgres and Redis
- Accounts or test keys for: Google OAuth, GitHub OAuth, Cloudflare Turnstile, Razorpay (test mode) and a Gemini API
  key from Google AI Studio

### Setup

```bash
git clone <this repository>
cd resume-analyzer

# Start Postgres and Redis
docker compose up -d

# Install all workspace dependencies
pnpm install
```

Create the env files:

| File | What goes in it |
| --- | --- |
| `packages/database/.env` | `DATABASE_URL`. The value in `.env.example` matches `compose.yml` |
| `apps/api/.env` | Database, Redis, auth, Turnstile, Razorpay and Gemini settings. See the [API environment table](apps/api/README.md#environment-variables) |
| `apps/web/.env` | `NEXT_PUBLIC_API_URL=http://localhost:8080` and the public keys. See the [web README](apps/web/README.md#environment-variables) |
| `apps/mobile/.env` | `EXPO_PUBLIC_API_URL` and friends. See the [mobile README](apps/mobile/README.md#environment-variables) |

Create the database tables (this also inserts the default prices), then start everything:

```bash
pnpm --filter @repo/database db:deploy
pnpm dev
```

| Service | URL |
| --- | --- |
| Website | http://localhost:3000 |
| API | http://localhost:8080/api |

`pnpm dev` builds the shared packages first, then runs the API, the website and the package watchers together. The
Android app runs separately: see the [mobile README](apps/mobile/README.md#running-it).

## Scripts

Run these from the repository root.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the API and the website in watch mode |
| `pnpm build` | Build every package and app |
| `pnpm lint` | Lint every package and app |
| `pnpm check-types` | Type-check every package that defines the task |
| `pnpm format` | Format TypeScript and Markdown with Prettier |
| `pnpm exec turbo dev --filter=api` | Run one app (and build what it depends on) |
| `pnpm --filter @repo/database db:migrate` | Create and apply a new migration after changing the schema |
| `pnpm --filter @repo/database db:studio` | Browse the database in Prisma Studio |

## Deployment

| Part | Where |
| --- | --- |
| API | A Node service on Render. A keep-alive ping stops the free plan from sleeping |
| Database | Managed PostgreSQL. Migrations use a direct connection (`DATABASE_URL_UNPOOLED`) when one is set |
| Redis | Hosted Redis over TLS (`rediss://`). The worker is tuned to send few commands while idle |
| Website | Any host that runs Next.js |
| Android app | Built with EAS Build: an APK for GitHub Releases, or an AAB for the Play Store |

## More documentation

- [API README](apps/api/README.md): architecture and flow diagrams, endpoints, data model, security
- [Website README](apps/web/README.md): routes, data fetching, auth, payments, design system
- [Mobile README](apps/mobile/README.md): screens, push notifications, builds and releases
