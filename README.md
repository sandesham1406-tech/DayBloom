# DayBloom — Personal Routine Management, Accountability & Analytics Platform

**Your day. Your goals. Your growth.**

DayBloom is a production-ready Next.js + TypeScript + Supabase (PostgreSQL, Auth, Realtime) + Recharts productivity platform built for Monday–Saturday routine planning, mindful task accountability, interactive trend analytics, WhatsApp reminder automation, PDF/CSV exports, and strict Sunday rest-day protection.

---

## Architecture & Tech Stack

- **Frontend:** Next.js 16 (App Router, `src/proxy.ts`), TypeScript, Tailwind CSS v4, Lucide Icons, Recharts
- **Database & Auth:** Supabase PostgreSQL with Row-Level Security (RLS), Supabase Auth, Supabase Realtime
- **WhatsApp Automation:** Official Meta WhatsApp Cloud API (with Twilio WhatsApp REST support) + Vercel Cron (`/api/cron/dispatch-reminders`)
- **Exports:** Real CSV & PDF generation (`jspdf` + `jspdf-autotable`)
- **Testing:** Vitest + Testing Library

---

## 1. Environment Variables (`.env.local`)

Copy `.env.example` to `.env.local` and fill in your credentials:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public anon key (safe for browser with RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (for Cron/Webhooks) | Server-only service key — **never expose to browser** |
| `NEXT_PUBLIC_APP_URL` | Yes | App base URL (`http://localhost:3000` or your Vercel domain) |
| `CRON_SECRET` | Yes | Bearer secret protecting `/api/cron/dispatch-reminders` |
| `WHATSAPP_PROVIDER` | Optional (`meta` default) | `meta` or `twilio` |
| `WHATSAPP_PHONE_NUMBER_ID` | For WhatsApp | Meta Cloud API Phone Number ID |
| `WHATSAPP_ACCESS_TOKEN` | For WhatsApp | Meta permanent system user token |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Optional | Meta WABA ID |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | For Webhook | Token for Meta webhook GET verification |
| `WHATSAPP_TEMPLATE_REMINDER` | For WhatsApp | Approved Meta template name (`daybloom_activity_reminder`) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | For WhatsApp | Template language code (`en`) |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_WHATSAPP_FROM` | If `WHATSAPP_PROVIDER=twilio` | Twilio WhatsApp credentials |

---

## 2. Database Setup (Supabase PostgreSQL)

1. Create a new Supabase project.
2. Open the **SQL Editor** in Supabase (or use `supabase db push`) and execute:
   - `supabase/migrations/0001_initial_schema.sql`
3. In **Authentication → URL Configuration**:
   - Set **Site URL** to your app URL (`http://localhost:3000` or `https://your-app.vercel.app`).
   - Add Redirect URLs: `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password` (plus production equivalents).
4. On first sign-in or sign-up, `POST /api/bootstrap` (and SSR layout) automatically initializes:
   - User profile, settings, notification preferences
   - 12 customizable categories
   - 5 routine templates (College Day, Exam Prep, Clinical Posting, Light Study, Recovery)
   - All 13 preloaded editable Monday–Saturday activities (`Wake Up` through `Sleep`, preserving gaps and keeping Sunday free).

---

## 3. Meta WhatsApp Cloud API Setup

1. Create a Meta Developer App with the **WhatsApp** product enabled.
2. Link your WhatsApp Business phone number and obtain `WHATSAPP_PHONE_NUMBER_ID` and a permanent System User `WHATSAPP_ACCESS_TOKEN`.
3. Create and submit an approved utility template named `daybloom_activity_reminder` (language `en`) with two body parameters:
   - `{{1}}` = Activity name
   - `{{2}}` = Scheduled time
4. Configure the Meta Webhook URL to `https://your-domain.vercel.app/api/webhooks/whatsapp` with verify token matching `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, subscribing to `messages` status updates (`sent`, `delivered`, `read`, `failed`).
5. In DayBloom's **Notifications** page, enter the WhatsApp number with country code, check the consent box, save, and click **Send Test Message**.

> **Note:** Until `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN` are configured, DayBloom clearly marks WhatsApp as unconfigured and uses in-app & browser notifications instead.

---

## 4. Local Development & Testing

```bash
npm install
cp .env.example .env.local
npm run dev
```

Run verification checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 5. Production Deployment (Render or Vercel)

### Option A: Deploy on Render (Web Service + Blueprint)
1. In Render Dashboard, click **New + → Blueprint** (or **New + → Web Service**) and connect `sandesham1406-tech/DayBloom`.
2. Render automatically detects `render.yaml`, or if configuring manually:
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/api/health`
3. Add your environment variables in Render (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL` = your Render `https://...onrender.com` URL, `CRON_SECRET`, and optional WhatsApp keys).
4. In Supabase **Authentication → URL Configuration**, add your Render URL (`https://your-app.onrender.com/auth/callback` and `https://your-app.onrender.com/reset-password`) to Redirect URLs.
5. For background reminders on Render (or free external cron), schedule a `GET` request every 5 minutes to `https://your-app.onrender.com/api/cron/dispatch-reminders` with header `Authorization: Bearer <CRON_SECRET>`.

### Option B: Deploy on Vercel
1. Push repository to GitHub and import into Vercel.
2. Add all environment variables from `.env.example` in Vercel Project Settings.
3. `vercel.json` automatically configures a Vercel Cron Job every 5 minutes (`*/5 * * * *`) hitting `/api/cron/dispatch-reminders` with `Authorization: Bearer $CRON_SECRET`.

---

## 6. Production-Readiness Checklist

- [x] PostgreSQL schema with foreign keys, indexes, check constraints, and `updated_at` triggers
- [x] Row-Level Security (RLS) enabled on all 19 tables (`auth.uid() = user_id`)
- [x] PostgreSQL-level Sunday exclusion (`EXTRACT(ISODOW FROM scheduled_date) <> 7`)
- [x] Immutable/versioned schedule snapshots (`activity_schedules`) preserving historical accuracy when routines change
- [x] Mandatory missed-task reason validation (`missed_activity_reasons`) + `activity_history` audit trail + Undo
- [x] Transparent daily productivity formula excluding Sunday and unstarted future tasks
- [x] Interactive Mon–Sat Weekly & Monthly connected dot/line charts + Monthly Heatmap + Written Reports
- [x] Idempotent background reminder scheduler with quiet hours, Sunday suppression, cancellation on completion/reschedule, and exponential retry backoff
- [x] Real CSV and PDF exports
- [ ] Configure live Supabase & Meta WhatsApp Cloud API credentials in deployment environment
