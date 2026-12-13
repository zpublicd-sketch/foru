# LOOPA — Don’t Buy It. Loop It.

> **"Use What You Need Without Buying It."** • **"Share More. Waste Less."**

Morocco's flagship peer-to-peer & partner-shop smart rental platform starting in Casablanca and major Moroccan cities. Built exclusively with **React (`.jsx`) + Tailwind CSS + Framer Motion + Recharts + Lucide React + Supabase (Auth, PostgreSQL, RLS, Storage, Realtime)**.

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your Supabase project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   VITE_APP_URL=https://loopa.ma
   ```

3. **Run Supabase SQL Migrations & Realtime Setup:**
   Open your Supabase Dashboard → **SQL Editor** and run in order:
   1. `supabase/migrations/001_loopa_schema.sql` (Creates all tables, triggers, RPCs for OTP handover/return & `8 Points = 1 MAD` conversion, and RLS policies)
   2. `supabase/migrations/002_storage_and_realtime.sql` (Enables `supabase_realtime` on `items`, `bookings`, `messages`, `notifications`, `disputes`, `condition_logs`, `profiles` + creates Storage buckets `item-photos`, `avatars`, `kyc-docs`, `condition-logs`)

4. **Start the dev server:**
   ```bash
   npm run dev
   ```

## Deploying to Vercel (`loopa.ma`)

1. Push this repository to GitHub and import into **Vercel**.
2. Set Framework Preset to **Vite**, Build Command to `npm run build`, Output Directory to `dist`.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_APP_URL=https://loopa.ma` in Vercel Environment Variables.
4. `vercel.json` is preconfigured with SPA rewrites for React Router.
5. Attach custom domain `loopa.ma` in Vercel Domains and add `https://loopa.ma/**` to Supabase Authentication → Redirect URLs.
