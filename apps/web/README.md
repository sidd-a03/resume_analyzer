# ResumeLens website

The Next.js website for **ResumeLens**: the landing page, the signed-in app where people upload resumes and read
their reports, credit purchases, and the admin panel.

> This app lives in the ResumeLens monorepo. For the whole project, see the [root README](../../README.md). All data
> comes from the [API](../api).

![Landing page](../../screenshots/web/web-landing.png)

![Pricing section](../../screenshots/web/web-pricing.png)

## Contents

- [Stack](#stack)
- [Pages](#pages)
- [Folder structure](#folder-structure)
- [How the website talks to the API](#how-the-website-talks-to-the-api)
- [Sign-in and sessions](#sign-in-and-sessions)
- [Following an analysis](#following-an-analysis)
- [Buying credits](#buying-credits)
- [Pricing and caching](#pricing-and-caching)
- [Admin panel](#admin-panel)
- [Design system](#design-system)
- [Running it](#running-it)
- [Environment variables](#environment-variables)

## Stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, with Cache Components, partial prefetching, the React Compiler and Turbopack turned on |
| UI | React 19, Tailwind CSS 4, shadcn/ui components on Base UI, lucide icons |
| Server data in the browser | TanStack Query 5 |
| Tables | TanStack Table, wrapped in a shared `DataTable` |
| Auth | better-auth's React client with the passkey, One Tap, phone number, admin and last-login-method plugins |
| Bot protection | Cloudflare Turnstile (`@marsidev/react-turnstile`) |
| Payments | Razorpay Standard Checkout, loaded only when someone buys |
| Charts, motion, toasts, themes | Recharts, Motion, Sonner, next-themes |
| Shared code | `@repo/validation` (Zod schemas, limits, types) and `@repo/permission` (roles) |

## Pages

The `app/` folder uses three route groups. Each has its own layout.

### Marketing: `app/(marketing)`

| Route | Page |
| --- | --- |
| `/` | Landing page: hero, who it's for, how it works, features, sample report, job match, privacy, pricing, FAQ |
| `/contact` | Contact details |
| `/privacy`, `/terms`, `/refund-policy` | Legal pages |

### Signed-in app: `app/(app)`

| Route | Page |
| --- | --- |
| `/dashboard` | Credit balance, welcome credit, an onboarding checklist, recent analyses |
| `/analyze` | Drop a PDF, pick a preview, full analysis or job match, and start it |
| `/analyses/[id]` | Live progress while it runs, then the full report: score, problems, sections, keywords, rewrites, job fit |
| `/history` | Every analysis, with search, filters, sorting and paging |
| `/credits` | Buy credit packs and see the credit ledger |
| `/settings` | Profile, connected Google and GitHub accounts, passkeys, theme, and deleting resumes or the whole account |

### Admin panel: `app/(admin)/admin`

| Route | Page |
| --- | --- |
| `/admin` | Overview: signups chart, analyses this month, banned users, abuse signals |
| `/admin/users` | Searchable user list |
| `/admin/users/[id]` | One user: balance, ledger, analyses, and actions (ban, set role, sessions, impersonate, grant or revoke credits, delete) |
| `/admin/pricing` | Edit packs and analysis costs |
| `/admin/audit` | Every admin action: who did what, to whom, and when |
| `/admin/abuse` | Accounts that share an IP, a device or the same resume |

Admin pages return a 404 to anyone who isn't an admin, so the panel's existence isn't revealed.

## Folder structure

```text
apps/web
├── app/
│   ├── (marketing)/         Public pages
│   ├── (app)/               Signed-in pages, with the sidebar layout and session watcher
│   ├── (admin)/admin/       Admin pages
│   ├── layout.tsx           Fonts, metadata, providers
│   ├── globals.css          Tailwind 4 theme: colour tokens in OKLCH, light and dark
│   ├── opengraph-image.tsx  Generated social preview image
│   └── apple-icon.tsx       Generated app icon
├── components/
│   ├── home/                Landing page sections
│   ├── analyze/             Dropzone and the analyze flow
│   ├── analysis/            Progress, report, "unlock full analysis"
│   ├── dashboard/           Dashboard cards
│   ├── history/             History table
│   ├── credits/             Buy button and ledger
│   ├── settings/            Settings cards (accounts, passkeys, data and privacy)
│   ├── admin/               Admin tables, dialogs, pricing editor, charts
│   ├── auth/                Sign-in dialog, OAuth buttons, One Tap, session watcher
│   ├── app/                 App shell: sidebar, top bar, user menu, impersonation banner
│   ├── layout/              Marketing navbar, footer, legal page layout
│   ├── shared/              Score ring, badges, data table, empty states, pricing cards
│   ├── widget/              Turnstile widget
│   └── ui/                  shadcn/ui primitives
├── lib/
│   ├── api.ts               Server-side API calls (forwards the user's cookies)
│   ├── api-client.ts        Browser API calls and uploads with progress
│   ├── queries/             TanStack Query options per area (analyses, credits, payments)
│   ├── actions/             Server Actions for the admin panel
│   ├── session.ts           getSession, requireUser, requireAdmin
│   ├── auth-client.ts       better-auth client
│   ├── razorpay.ts          Loads Razorpay Checkout on demand
│   └── pricing.ts           Cached pricing fetch
├── constants/               Brand, API URLs, pricing copy, admin limits, sample data for the landing page
├── hooks/                   useStartAnalysis, media queries
├── provider/                Theme and TanStack Query providers
└── public/.well-known/assetlinks.json   Lets the Android app use this site's passkeys
```

## How the website talks to the API

The API is a separate service. The website never touches the database. Every API response is wrapped as
`{ statusCode, success, message, data }`, and the helpers return only `data`.

| Where the code runs | Helper | How it authenticates |
| --- | --- | --- |
| Server Components and Server Actions | `apiFetch` and `apiRequest` in `lib/api.ts` | Forwards the incoming request's cookies to the API |
| Client components | `apiClientFetch` in `lib/api-client.ts`, always through TanStack Query | The browser sends the session cookie (`credentials: "include"`) |
| PDF upload | `apiClientUpload` in `lib/api-client.ts` | Uses `XMLHttpRequest`, because `fetch` can't report upload progress |

Rules the code follows:

- A page loads its first data on the server, then hands it to TanStack Query as `initialData`. The page renders
  with data, and the browser keeps it fresh.
- Query options (keys, polling, retries) live in `lib/queries/<area>.ts`, not inside components.
- Server Actions are public endpoints, so each admin action checks the role and validates the input again. The API
  checks both too and is the real gate.
- Error messages from the API are written for users, so they're shown as they are. Rate-limit errors become "You're
  going a bit fast".

## Sign-in and sessions

- Sign-in happens in a dialog that opens from anywhere. A protected page redirects to `/?auth=1`, which opens it.
- Options: Google, GitHub, Google One Tap and passkeys. Social sign-in needs a Cloudflare Turnstile token first.
- The session is an httpOnly cookie set by the API. `lib/session.ts` reads it on the server with `getSession`
  (cached per request), and `requireUser` and `requireAdmin` guard pages.
- `SessionWatcher` notices when the session ends (for example, sign-out in another tab), clears cached data and
  sends the user out.
- When an admin impersonates a user, a banner shows on every page with a button to stop.
- Settings can link a second provider, add or remove passkeys, delete all resumes, or delete the account. Destructive
  actions ask the user to type a confirmation word.

## Following an analysis

Analyses run in a background queue on the API, so the report page follows the status with smart polling (in
`lib/queries/analyses.ts`):

```mermaid
flowchart TD
    open["Open /analyses/[id]<br/>server renders the current state"] --> poll{"Finished?"}
    poll -->|no, under 30 s old| fast["Ask again in 2 s"]
    poll -->|no, older| slow["Ask again in 5 s"]
    fast --> poll
    slow --> poll
    poll -->|"no, over 15 min old"| stalled["Stop. Show 'taking longer than usual'<br/>and a Check again button"]
    poll -->|yes| refresh["router.refresh()<br/>the server renders the report"]
```

Polling also stops on a 4xx error. The history table polls every 5 seconds while any row is still running. Status
changes only two or three times per analysis, so polling is simpler than WebSockets and costs little.

## Buying credits

```mermaid
sequenceDiagram
    participant U as User
    participant W as Website
    participant API as API
    participant RP as Razorpay Checkout

    U->>W: Click "Buy Standard"
    W->>API: POST /payments/orders (while loading checkout.js in parallel)
    API-->>W: Order id, amount, public key, prefill
    W->>RP: Open Checkout
    U->>RP: Pay with UPI, card or net banking
    RP-->>W: Payment id and signature
    W->>API: POST /payments/verify (retried if only the network failed)
    API-->>W: Paid
    W->>W: Refresh the balance and the ledger
```

The website never decides a price or adds credits. The API checks the signature and the captured amount.

## Pricing and caching

Pricing appears on the landing page, which is rendered ahead of time. `getPricing()` in `lib/pricing.ts` is a
`"use cache"` function tagged `pricing`:

- It's cached for hours. If the API doesn't answer within 8 seconds (for example, a sleeping free-tier server
  during a build), it shows "pricing unavailable" and caches that for seconds only.
- When a superadmin saves a price, the Server Action calls the API, then `updateTag("pricing")`, so the new price
  shows at once.

## Admin panel

- The panel uses the same roles as the API, from `@repo/permission`. Buttons a role can't use are disabled with an
  explanation (`GatedButton`), so admins aren't surprised by a 403.
- User management (list, ban, role, sessions, impersonate, delete) uses better-auth's admin plugin. Credits, the
  audit log, abuse signals and pricing use the API's admin routes.
- Ban and credit dialogs ask for a reason or note, which ends up in the audit log.

## Design system

The look is a warm "paper and red pen" style, defined in `app/globals.css`:

- **Fonts:** Fraunces for headings, IBM Plex Sans for text, IBM Plex Mono for numbers and labels, Caveat for the
  handwritten notes on the sample resume.
- **Colours:** OKLCH tokens for light and dark themes. Dark mode follows the system and can be changed in settings.
- **Motion:** Motion animations respect the user's reduced-motion setting.
- The Android app reuses these colours and fonts, so both feel like one product.

## Running it

From the repository root, with the API running (see the [root README](../../README.md#getting-started)):

```bash
pnpm exec turbo dev --filter=web
```

Open http://localhost:3000. Or run `pnpm dev` from the root to start the API and the website together.

| Script (`pnpm --filter web <script>`) | What it does |
| --- | --- |
| `dev` | Development server with Turbopack |
| `build` | Production build |
| `start` | Serve the production build |
| `lint` | ESLint, including the TanStack Query plugin |

## Environment variables

Set these in `apps/web/.env`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | The API's base URL, for example `http://localhost:8080` (no `/api` at the end) |
| `NEXT_PUBLIC_SITE_URL` | This site's public URL, used for metadata and social images |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google One Tap. Leave it out to turn One Tap off |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key |
| `IP_ADDRESS` | Optional. Your computer's LAN IP, so a phone on the same network can open the dev server |

For sign-in to work in development, the API's `FRONTEND_URL` must be `http://localhost:3000`.
