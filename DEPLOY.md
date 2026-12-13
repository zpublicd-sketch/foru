# Deploying LOOPA (Vite + React + Supabase + Vercel)

## 1. Run `supabase/full_setup_and_rls.sql` in Supabase SQL Editor
1. Open your Supabase project -> **SQL Editor** -> **New query**.
2. Paste the entire contents of [`supabase/full_setup_and_rls.sql`](supabase/full_setup_and_rls.sql) and click **Run**.
   - Creates all tables (`profiles`, `items`, `bookings`, `conversations`, `messages`, `reviews`, `reports`, `favorites`, `notifications`, `admin_audit_logs`, `condition_logs`, `subscriptions`, `transactions`, `disputes`, `support_tickets`), triggers, RPCs, `public_profiles` view, Realtime publications, Storage buckets (`avatars`, `item-images`, `item-photos`, `condition-logs`, `chat-attachments`, and private `kyc-docs`), and hardened RLS policies.
3. In **Supabase -> Authentication -> URL Configuration**:
   - Set **Site URL** to `https://loopa.ma`.
   - Add these entries to **Redirect URLs**:
     - `https://loopa.ma/**`
     - `http://localhost:5173/**`
4. In **Supabase -> Authentication -> Emails (Templates)**:
   - Paste the 6 branded HTML templates from [`supabase/email-templates/`](supabase/email-templates/README.md) (`confirm-signup.html`, `magic-link.html`, `reset-password.html`, `change-email.html`, `invite-user.html`, `reauthentication.html`).
5. In **Supabase -> Authentication -> Providers -> Google**:
   - Enable Google OAuth and add your Google Cloud OAuth Client ID & Client Secret so **"Continue with Google"** works in production and locally.

## 2. Promote First Admin in `profiles`
1. Sign up normally in the app with the email you want as Admin (or note your existing user email).
2. Run this in the Supabase **SQL Editor** (or promote via `loopaadmin@gmail.com` which auto-promotes):
   ```sql
   UPDATE public.profiles
   SET role = 'admin', verified_owner = TRUE, kyc_status = 'approved'
   WHERE lower(email) = 'your-admin-email@example.com';
   ```

## 3. Deploy the `loopa-assistant` Supabase Edge Function (LOOPA AI)
1. Set your Gemini API key as a Supabase Edge Function secret (never put `GEMINI_API_KEY` into Vercel `VITE_*` variables):
   ```bash
   npx supabase secrets set GEMINI_API_KEY=your-gemini-api-key
   ```
2. Deploy the `loopa-assistant` function:
   ```bash
   npx supabase functions deploy loopa-assistant
   ```

## 4. Set `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` in Vercel and Deploy
1. Push your repository to GitHub (verify `.env` is ignored via `.gitignore`).
2. Import the repository in [Vercel](https://vercel.com/new):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_URL` (your Vercel deployment URL)
   - Never add `SUPABASE_SERVICE_ROLE_KEY` or `JWT_SECRET` to Vercel `VITE_*` client variables.
4. Click **Deploy**. `vercel.json` handles SPA client-side routing (`/(.*) -> /index.html`).

## Local Development
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_URL`, and optionally `VITE_GEMINI_API_KEY` (for local LOOPA AI dev fallback when the Edge Function is not deployed).
3. Run `npm install && npm run dev`.
