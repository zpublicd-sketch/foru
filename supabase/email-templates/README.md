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

## Quick Setup in Supabase Dashboard
1. Open your project in **Supabase Dashboard**.
2. Go to **Authentication → Emails** (under **Configuration** / **Notifications**).
3. Select each template tab, paste the **Subject Line** from the table above, switch the editor to **Source / HTML**, and paste the matching `.html` file contents.
4. Click **Save** on each tab, and verify your **Site URL** (`https://loopa.ma` or your production URL) under **Authentication → URL Configuration** so `{{ .SiteURL }}` and `{{ .ConfirmationURL }}` resolve properly.
