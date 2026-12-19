# Deploying ChurchOne Live (Supabase PostgreSQL + Vercel)

Your dedicated **Supabase PostgreSQL 17** database is already created, migrated, and secured with Row-Level Security (RLS):

- **Supabase Project:** `church-one` (`ogauqzwnoxghudkrvcpx`)
- **Region:** Singapore (`ap-southeast-1`) — low latency for the Philippines & SEA
- **Project URL:** `https://ogauqzwnoxghudkrvcpx.supabase.co`
- **Tables Created:** All 20 multi-tenant tables + foreign-key indexes + RLS enabled

---

## Step 1: Switch Prisma to PostgreSQL for Production

When deploying to Vercel (or running locally against Supabase), copy `prisma/schema.postgresql.prisma` over `prisma/schema.prisma`, OR use the built-in script:

```bash
npm run db:use-postgres
```

Then set your `DATABASE_URL` and `DIRECT_URL` (copy from `.env.example` and replace `[YOUR-DB-PASSWORD]` with your Supabase database password from **Supabase Dashboard → Project Settings → Database**).

---

## Step 2: Deploy to Vercel (Free Hobby Tier Ready)

1. Push `church-one` to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import your repository.
3. Add these **Environment Variables** in Vercel:
   - `DATABASE_URL` *(Supabase Transaction Pooler URI with `?pgbouncer=true`)*
   - `DIRECT_URL` *(Supabase Session Pooler / Direct URI)*
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://ogauqzwnoxghudkrvcpx.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_4x4RX6ekIz_GWMMjDTKabQ_V8j5JYIk`
   - `APP_NAME` = `ChurchOne`
   - `NEXT_PUBLIC_APP_NAME` = `ChurchOne`
4. Set **Build Command** in Vercel to:
   ```bash
   npm run build:prod
   ```
5. Click **Deploy**!

---

## Step 3: Install as Mobile App (PWA)

Once deployed on your HTTPS Vercel domain (e.g., `https://church-one.vercel.app`):
- Open any church link (e.g., `/c/new-born-church`) on **Android Chrome** or **iOS Safari**.
- Tap **"Add to Home Screen"** — it installs with the ChurchOne icon and runs full-screen like a native app!
- Live **Camera QR Attendance Scanner** works automatically over HTTPS!

---

## Pre-Seeded Cloud Accounts (Password: `password123`)

- **Platform Super Admin (App Owner):** `admin@churchone.app` → `/super-admin`
- **Senior Pastor — New Born Church (PRO Yearly):** `pastor.cris@newbornchurch.org` → `/c/new-born-church`
- **Senior Pastor — Grace Fellowship Cebu (BASIC Free):** `pastor@gracecebu.org` → `/c/grace-cebu`
