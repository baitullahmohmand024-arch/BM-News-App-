# BM NEWS

Global news intelligence, cross-source verification, bilingual English & Urdu AI editorial studio, reference-guided graphics composer, and official Meta Graph API publishing platform.

## Architecture

- **Frontend:** React 19, Vite, Tailwind CSS v4 (Dark Navy/Gold + Light Broadsheet dual theme), Recharts, mobile-first Capacitor-compatible layout.
- **Cloud Backend (`server.ts`):** Express + TypeScript + SQLite (`better-sqlite3`, WAL mode) with an independent **15-minute scheduled RSS/API discovery engine** and concurrency lock. Runs continuously regardless of whether the Android app is open.
- **Editorial AI:** Server-side `@google/genai` (`gemini-4-hydrogen`) for Google Search grounded cross-source verification, original bilingual English & Urdu copy generation, and multimodal layout token extraction from uploaded reference graphics.
- **Official Publishing:** Meta Graph API v21.0 popup OAuth for Facebook Pages, AES-256-GCM encrypted server-side token storage, transparent publishing rules engine, and immutable audit log. Instagram Graph API is architected for Phase 2 activation.

## Environment Variables

Copy `.env.example` to `.env` (or configure in **Settings → Secrets** in AI Studio / Cloud Run):

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for AI) | Server-side Gemini editorial AI & verification (managed automatically in AI Studio) |
| `APP_URL` | Yes (for OAuth) | Public base URL of the hosted backend (e.g. `https://your-app.run.app`) |
| `META_APP_ID` | For Facebook | Meta for Developers App ID |
| `META_APP_SECRET` | For Facebook | Meta for Developers App Secret |
| `ADMIN_PASSCODE` | Optional | Overrides the first-run admin setup claim form |
| `TOKEN_ENCRYPTION_KEY` | Recommended | 32-byte hex key or passphrase to encrypt stored Meta tokens at rest |
| `NEWSAPI_KEY` | Optional | Activates NewsAPI.org top headlines provider |
| `GNEWS_API_KEY` | Optional | Activates GNews global headlines provider |

## Local Development

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000` and launches the initial RSS discovery sync automatically.

## Packaging as an Android APK (GitHub Actions + Capacitor)

1. Push this repository to GitHub.
2. Deploy the cloud backend (`server.ts`) so the Android app has a live API endpoint and continuous 15-minute discovery schedule.
3. In your GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_API_BASE_URL` = your deployed backend URL (e.g. `https://your-service.run.app`)
4. Open the **Actions** tab and run **Build BM NEWS Android APK** (or push to `main`).
5. Download the `bm-news-android-debug-apk` artifact containing `app-debug.apk`.

Configuration summary:
- App ID: `com.bmnews.app`
- Node.js: `22`
- Java: `21 (Temurin)`
- Capacitor: `7.x` (Gradle 8 / Android SDK 35 compatible)
