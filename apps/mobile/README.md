# ResumeLens for Android

The Android app for **ResumeLens**, built with Expo and React Native. Upload a PDF resume from your phone, start a
review, and get a push notification when the report is ready.

> This app lives in the ResumeLens monorepo. For the whole project, see the [root README](../../README.md). It uses
> the same [API](../api) and the same account as the [website](../web).

<p align="center">
  <img src="../../screenshots/mobile/mobile-landing.jpeg" alt="Welcome screen with a sample report" width="280">
  &nbsp;&nbsp;
  <img src="../../screenshots/mobile/mobile-auth-options.jpeg" alt="Sign-in sheet with Google, GitHub and passkey" width="280">
</p>

<p align="center"><em>The welcome screen, and the sign-in sheet with Cloudflare Turnstile and passkeys.</em></p>

## Contents

- [What the app does](#what-the-app-does)
- [Stack](#stack)
- [Screens](#screens)
- [Folder structure](#folder-structure)
- [How it works](#how-it-works)
- [Push notifications](#push-notifications)
- [Running it](#running-it)
- [Environment variables](#environment-variables)
- [Release builds](#release-builds)
- [Conventions](#conventions)

## What the app does

- **Sign in without passwords:** Google, GitHub or a passkey. Signing in for the first time creates the account.
- **Analyse a resume:** pick a PDF from the phone, choose a free preview, a full analysis or a job match, and start
  it. The app checks the file size and name before uploading and shows upload progress.
- **Follow it live:** the analysis screen shows each step while it runs, then the full report: score, problems,
  section feedback, keywords and rewritten bullet points.
- **Get notified:** a push notification arrives when the review finishes or fails. Tapping it opens the report.
- **History:** every analysis, loaded 20 at a time as you scroll.
- **Credits:** the balance is shown on the home screen. Buying credits, connecting accounts and deleting data open
  the website in an in-app browser.
- **Passkeys:** add and list passkeys from the settings screen.
- **Light and dark themes** that follow the system.

**Android is the target platform.** The iOS build only needs to keep working.

## Stack

| Concern | Choice |
| --- | --- |
| Framework | Expo SDK 58, React Native 0.88, React 19, React Compiler |
| Navigation | Expo Router with typed routes, a custom tab bar, and form sheets from react-native-screens |
| Server data | TanStack Query 5 |
| Auth | better-auth's Expo client. The session cookie is kept in `expo-secure-store` |
| Passkeys | `expo-better-auth-passkey` |
| Bot protection | Cloudflare Turnstile, running in a `react-native-webview` |
| Push | `expo-notifications`, through the Expo Push Service and Firebase Cloud Messaging |
| Files | `expo-document-picker` |
| UI | `pressto` pressables, Reanimated, Gesture Handler, Keyboard Controller, `react-native-svg`, lucide icons |
| Fonts | Fraunces, IBM Plex Sans, IBM Plex Mono and Caveat through `@expo-google-fonts` |
| Shared code | `@repo/validation`: upload limits, request schemas and types shared with the API and the website |

## Screens

Routes live in `src/app/`. Each file is a screen.

| Route | Screen | Shown when |
| --- | --- | --- |
| `sign-in` | Welcome screen with a sample report | Signed out |
| `sign-in-options` | Sign-in sheet: Google, GitHub, Turnstile, passkey | Signed out |
| `(tabs)/index` | Home: credit balance, recent analyses | Signed in |
| `(tabs)/analyze` | Pick a PDF, choose the analysis type, add a job description for a job match | Signed in |
| `(tabs)/history` | All analyses | Signed in |
| `(tabs)/settings` | Account, passkeys, links to the website | Signed in |
| `analysis/[id]` | Live progress, then the report, or why it failed | Signed in |
| `sign-out` | Sign-out confirmation sheet | Signed in |

The root layout uses `Stack.Protected`. Signed-out users can only reach the sign-in screens and signed-in users can
only reach the app, so no screen has to check the session itself.

## Folder structure

```text
apps/mobile
├── src/
│   ├── app/                    Screens (Expo Router)
│   │   ├── _layout.tsx         Fonts, splash screen, theme, protected routes, push handling
│   │   ├── (tabs)/             Home, Analyze, History, Settings
│   │   ├── analysis/[id].tsx   One analysis
│   │   └── sign-in*.tsx, sign-out.tsx
│   ├── components/
│   │   ├── ui/                 Button, card, text, text field, sheet, score ring, score badge
│   │   ├── analysis/           The report
│   │   ├── analyze/            Resume picker with upload progress
│   │   ├── auth/               Turnstile WebView, brand icons
│   │   └── tab-bar.tsx         Floating tab bar
│   ├── hooks/                  usePushNotifications, useStartAnalysis
│   ├── lib/
│   │   ├── api.ts              apiFetch and apiUpload (attach the session cookie)
│   │   ├── auth-client.ts      better-auth Expo client
│   │   ├── queries.ts          Query client and query options
│   │   ├── analysis.ts         Analysis types and polling rules
│   │   ├── push.ts             Notification channel, permission, token registration
│   │   └── config.ts           URLs and keys from EXPO_PUBLIC_* variables
│   └── theme/                  Colours (converted from the website's OKLCH tokens), fonts, spacing
├── plugins/with-release-signing.js   Config plugin for local release signing
├── assets/                     Icons, adaptive icon layers, splash, notification icon
├── app.json                    Expo config: package name, plugins, EAS project
└── eas.json                    EAS Build profiles
```

`android/` is generated by `expo prebuild` and isn't edited by hand. Native changes go through `app.json` or a config
plugin.

## How it works

- **API calls.** `apiFetch` in `src/lib/api.ts` reads the session cookie from SecureStore through the auth client
  and sends it with each request. Every API response is wrapped as `{ data }`, and the helper returns `data`.
- **Uploads** use `XMLHttpRequest` with a `FormData` file entry (`{ uri, name, type }`), so the file streams from
  disk and the app can show progress. The API checks the file again in full.
- **Turnstile in a WebView.** The API asks for a Turnstile token before social sign-in, but React Native can't run
  the widget. It runs in a small WebView whose page uses the website's origin as its base URL, which the site key
  already allows. The token is posted back to React Native.
- **Passkeys** use the website's domain. The website publishes the app's signing certificate in
  `/.well-known/assetlinks.json`, and the API accepts the app's key hash through `PASSKEY_ANDROID_ORIGINS`.
- **Polling.** The analysis screen polls the API until the analysis finishes, the same way the website does.
- **Switching accounts.** When a user signs out, the query cache is cleared, so the next account never sees the
  previous one's data.

## Push notifications

```mermaid
sequenceDiagram
    participant App as Android app
    participant API as API
    participant Expo as Expo Push Service
    participant FCM as Firebase Cloud Messaging

    App->>App: User starts an analysis, so ask for notification permission
    App->>API: POST /api/push-tokens (Expo push token)
    Note over API: The analysis finishes in the background worker
    API->>Expo: Title, short body, data.url = /analysis/id
    Expo->>FCM: Forward
    FCM-->>App: Notification on the lock screen
    App->>App: Tap opens /analysis/id and refreshes the lists
```

- Permission is asked when the user starts an analysis, when it's clearly useful, not at sign-in. After sign-in, the
  app registers only if permission was already given.
- Notifications carry only the analysis type, the score and an in-app path. They pass through Expo and Google and
  show on the lock screen, so they never include resume content or the file name.
- If the app is open when a result arrives, it refreshes the analysis lists and the balance (a failure refunds
  credits).
- The token is removed from the API before sign-out. Tokens of uninstalled apps are deleted when Expo reports them.
- Android uses an `analyses` notification channel with high importance.

## Running it

Native modules (passkeys, SecureStore, notifications) don't run in Expo Go, so the app needs a development build.
You need the Android SDK and a JDK, and an emulator or a phone with USB debugging.

```bash
# From the repository root: install and build the shared packages
pnpm install
pnpm exec turbo run build --filter=mobile^...

# Build and install the development app, then start Metro
cd apps/mobile
npx expo run:android
```

After the first build, `npx expo start` is enough until a native dependency changes.

To use an API running on your computer, set `EXPO_PUBLIC_API_URL` to an address the phone can reach: your LAN IP
on a real phone, or `http://10.0.2.2:8080` on the Android emulator.

| Command | What it does |
| --- | --- |
| `npx expo run:android` | Prebuild, compile with Gradle, install, start Metro |
| `npx expo start` | Start Metro for an installed development build |
| `npx expo lint` | Lint |
| `npx tsc --noEmit` | Type-check |
| `npx expo install <package>` | Add a package at the version that matches the Expo SDK |

## Environment variables

Set these in `apps/mobile/.env` for local builds.

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | The API's base URL, without `/api` |
| `EXPO_PUBLIC_WEB_URL` | The website's URL, opened for buying credits and account settings, and used as the Turnstile origin |
| `EXPO_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key (the same one the website uses) |

For EAS builds, these come from the EAS `production` environment. `.env` is gitignored and never uploaded.

## Release builds

Releases are built in the cloud with EAS Build and signed with the release key stored on EAS.

```bash
eas build -p android --profile apk          # APK for GitHub Releases
eas build -p android --profile production   # AAB for the Play Store
```

| Profile | Output |
| --- | --- |
| `development` | Development client, internal distribution |
| `preview` | Internal test build |
| `production` | Android App Bundle (AAB). The build number goes up automatically |
| `apk` | The production build as an installable APK |

- `versionCode` is managed by EAS (`appVersionSource: "remote"`). `version` in `app.json` is changed by hand.
- During an EAS build, `eas-build-post-install` builds the shared workspace packages the app imports.
- For a local release build (`./gradlew assembleRelease`), `plugins/with-release-signing.js` reads the keystore
  path and passwords from `RESUMELENS_UPLOAD_*` in `~/.gradle/gradle.properties`, so they never enter the repo.
- Push needs `google-services.json` (Firebase project for the package `in.achinta.resumelens`) and the EAS project
  id in `app.json`.

## Conventions

The full rules are in [CLAUDE.md](CLAUDE.md). The main ones:

- Buttons and pressables use `PressableScale` from `pressto` (or the shared `Button`).
- Sheets are Stack routes shown as form sheets, wrapped in `SheetBody`. The app doesn't use React Native's `Modal`.
- Lists that grow use `FlatList`. `ScrollView` is only for a few fixed sections.
- Platform-specific code goes in `.android.tsx` and `.ios.tsx` files, with a default file to fall back on.
- Colours come from `useTheme()` and are never hard-coded. Floating chrome uses the card style, not glass.
- `better-auth` and every `@better-auth/*` package stay on the same version as the API.
