# LOOPA — Supabase Auth Email Templates

Paste each HTML file below into **Supabase Dashboard → Authentication → Emails (Templates)**.
All templates use inline CSS + table-based layouts (`max-width: 520px`, `#0B0D14` background, `#131622` card surface, `#FF5A5F` CTA buttons) for consistent rendering across Gmail, Outlook, and Apple Mail.

| Supabase Dashboard Tab | File Name | Recommended Subject Line | Go Variables Used |
| --- | --- | --- | --- |
| **Confirm signup** | [`confirm-signup.html`](./confirm-signup.html) | `Welcome to LOOPA — Confirm your email address` | `{{ .ConfirmationURL }}`, `{{ .SiteURL }}` |
| **Magic Link** | [`magic-link.html`](./magic-link.html) | `Your LOOPA Magic Sign-In Link` | `{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .SiteURL }}` |
| **Reset Password** | [`reset-password.html`](./reset-password.html) | `Reset your LOOPA password` | `{{ .ConfirmationURL }}`, `{{ .SiteURL }}` |
| **Change Email Address** | [`change-email.html`](./change-email.html) | `Confirm your new email address on LOOPA` | `{{ .ConfirmationURL }}`, `{{ .NewEmail }}`, `{{ .Email }}`, `{{ .SiteURL }}` |
| **Invite user** | [`invite-user.html`](./invite-user.html) | `You're invited to join LOOPA` | `{{ .ConfirmationURL }}`, `{{ .SiteURL }}` |
| **Reauthentication** | [`reauthentication.html`](./reauthentication.html) | `Your LOOPA security verification code: {{ .Token }}` | `{{ .Token }}`, `{{ .SiteURL }}` |

## Branded Email Logo Asset
- **Public Logo URL:** `https://loopav2.vercel.app/logo-email.png` (exported from `public/logo-email.png`, `360 x 92 px` transparent PNG).
- **Important:** Deploy to Vercel first so `https://loopav2.vercel.app/logo-email.png` is live, then sync these templates to Supabase (either via `npm run sync-emails` or by pasting them in Supabase Dashboard).

## One-Command Sync (Recommended)
1. Add `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` to your gitignored `.env` file.
2. Run `npm run sync-emails` to push all 6 HTML templates to Supabase Auth via the Management API.

## Quick Setup in Supabase Dashboard
1. Open your project in **Supabase Dashboard**.
2. Go to **Authentication → Emails** (under **Configuration** / **Notifications**).
3. Select each template tab, paste the **Subject Line** from the table above, switch the editor to **Source / HTML**, and paste the matching `.html` file contents.
4. Click **Save** on each tab, and verify your **Site URL** (`https://loopa.ma` or your production URL) under **Authentication → URL Configuration** so `{{ .SiteURL }}` and `{{ .ConfirmationURL }}` resolve properly.
