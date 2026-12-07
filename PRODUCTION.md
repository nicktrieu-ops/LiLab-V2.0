# LiLab in production

How LiLab V2.0 runs for up to 1,000 users: what protects it, what it costs, and what to do
before and after launch. Checked on 6 December 2026.

## How it fits together

| Part | Where it runs | Notes |
|---|---|---|
| Web app (React + Vite) | Vercel, static files on the CDN | `npm run build` → `dist/` |
| API (Node + Express, `server.ts`) | Vercel Function `api/index.ts` | All `/api/*` routes. AI keys live here only. |
| Sign-in | Firebase Authentication | Google and email/password, email verification, password reset |
| Data | Cloud Firestore (database `ai-studio-70d289f5-…`) | Rules in `firestore.rules`, tested in CI |
| Files | Cloud Storage | Curriculum PDFs, recorded narration |

## Security in place

- **Private accounts.** Each person reads and edits only their own profile, and can only
  change their name, phone, photo and language. Role and approval status are admin-only.
- **New sign-ups wait for approval.** Self-registered accounts start as `pending` and cannot
  read academy data until an admin approves them in CRM > Sign-ups.
- **Families see only their own children and invoices; teachers see only the children they
  teach; the CRM is admin-only.** Every collection is denied by default.
- **Rules are tested.** `tests/firestore-rules.test.mjs` checks the above against the Firestore
  emulator on every push (GitHub Actions, `.github/workflows/ci.yml`).
- **API keys never reach the browser.** Only `VITE_` variables are bundled. Every AI route
  checks the Firebase ID token and the caller's role on the server.
- **Abuse limits.** Per-user and per-IP rate limits on AI routes, a daily cap for signed-out
  visitors (`LILAB_GUEST_DAILY_AI_CAP`), optional App Check.
- **No internal errors shown to users** in production; full details go to the server log.
- **Security headers** on every response (HSTS, no framing by other sites, no MIME sniffing,
  camera and location off, microphone only for LiLab itself).

## Capacity and cost for 1,000 users

Rough daily load with 1,000 accounts, about 300 active on a school day and 5 staff:

| Item | Estimate per day | Free quota per day | Cost beyond free |
|---|---|---|---|
| Firestore reads | ~150,000 (staff screens load whole lists; families load their own) | 50,000 | $0.03–0.04 per 100,000 → about **$1–2 / month** |
| Firestore writes | ~3,000 | 20,000 | none |
| Storage downloads | well under 100 GB / month | 100 GB / month | none |
| AI calls | the real cost driver | none | capped by rate limits and the guest cap; watch the Gemini / OpenRouter dashboards |

Firestore's free quota applies to one database per project. If the named LiLab database is
not the project's first, every read is billed (still about $1–2 a month at this size).

Nothing here needs re-architecting before 1,000 users. Signs it is time to: staff screens
taking more than a few seconds to open, or Firestore reads passing ~1 million a day. The fix
then is paging the admin lists (students, assessments, invoices) instead of loading them whole.

## Before launch (owner checklist)

1. **Vercel plan.** The Hobby plan is for personal, non-commercial use only. A paid academy
   needs **Vercel Pro**.
2. **Environment variables** in Vercel (see `.env.example`): `GEMINI_API_KEY`,
   `OPENROUTER_API_KEY`, `APP_URL`. Redeploy after adding them. `/api/health` shows which
   services are configured (never their values).
3. **Firebase Authentication:** Google and Email/Password both enabled; `lilab-v2.vercel.app`
   (and any custom domain) under Authorized domains; the email templates (verification,
   password reset) translated to Vietnamese in Authentication > Templates.
4. **Publish `firestore.rules`** after every change to it (Firebase console > Firestore > Rules,
   or `npx firebase-tools deploy --only firestore:rules --project gen-lang-client-0900806695`).
   LiLab uses the named database `ai-studio-70d289f5-...` (see `firebase-applet-config.json`);
   `firebase.json` targets it, so the deploy never touches the unused `(default)` database.
5. **Backups:** turn on point-in-time recovery and a daily scheduled backup for the database
   (Firestore > Disaster recovery). Both need billing enabled.
6. **Budget alerts** in Google Cloud Billing (for example at $10, $25, $50) and spending limits
   in the Gemini and OpenRouter dashboards.
7. **App Check** (recommended once traffic grows): register a reCAPTCHA Enterprise key, set
   `VITE_RECAPTCHA_SITE_KEY` and `LILAB_REQUIRE_APP_CHECK=true`.
8. **V2.1 automation, payments and files** (all optional, each feature switches itself off
   until its keys are set; the admin "Nhắc lịch & Khuyến mãi" tab shows which channels are live):
   - `CRON_SECRET` turns on the 18:00 reminders and the 02:00 daily backup (Vercel Cron).
   - `RESEND_API_KEY` + `LILAB_EMAIL_FROM` (or `SMTP_WEBHOOK_URL`) for email reminders.
   - `ZALO_OA_ACCESS_TOKEN` + `ZALO_ZNS_TEMPLATE_ID` (or `ZALO_WEBHOOK_URL`) for Zalo reminders.
   - `ZALOPAY_APP_ID`, `ZALOPAY_KEY1`, `ZALOPAY_KEY2`, and `ZALOPAY_ENDPOINT=https://openapi.zalopay.vn`
     once the merchant account is approved (sandbox is the default). Set the ZaloPay callback URL to
     `https://lilab-v2.vercel.app/api/payments/zalopay/callback`.
   - `LILAB_STORAGE_BUCKET` (and optionally `LILAB_BACKUP_BUCKET`) for Master Files and backups.
     Only Super Admins can see, run or download backups.

## Known risks, decided for now

- **Self-reported payments.** A parent who pays by QR transfer marks their own invoice as
  paid, with a transfer reference. The amount cannot be changed, but the payment is not
  confirmed by the bank. Reconcile against the bank statement in Kế Toán & Ngân Hàng; if
  this becomes a problem, add an "awaiting confirmation" status that only admins can clear.
- **Rate limits live in each server instance's memory**, so a burst spread across several
  Vercel instances gets a little more through. The daily guest cap and provider spending
  limits are the backstop. A shared store (Upstash Redis) would make limits exact.
- **Admin screens load full lists.** Fine at this size; see "Capacity" for when to page them.

## Running it

| Task | Command |
|---|---|
| Local development | `npm run dev` (needs `.env`) |
| Type check | `npm run typecheck` |
| Production build | `npm run build` |
| Shareable preview with sample data | `npm run build:preview` |
| Rules tests (needs Java 21) | `npm run test:rules` |

Pushing to `main` runs CI and deploys to Vercel. Vercel keeps every deployment, so a bad
release is rolled back from the Vercel dashboard (Deployments > … > Promote to production).
