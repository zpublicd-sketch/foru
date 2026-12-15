import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInviteHtml(params: {
  organizerName: string;
  itemTitle: string;
  bookingCode: string;
  startDate: string;
  endDate: string;
  shareAmount: number;
  inviteUrl: string;
}) {
  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#090B10;color:#F8FAFC;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#090B10;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#11141D;border:1px solid rgba(255,255,255,0.12);border-radius:24px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.04em;color:#FFFFFF;">LOOPA <span style="font-size:12px;color:#F97316;font-family:monospace;">GROUP RENTAL</span></div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 8px;font-size:12px;font-family:monospace;color:#38BDF8;text-transform:uppercase;letter-spacing:0.14em;">Split Cost Invitation • ${escapeHtml(params.bookingCode)}</p>
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#FFFFFF;">${escapeHtml(params.organizerName)} invited you to split a LOOPA rental</h1>
              <div style="background:#171A23;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:18px;margin-bottom:24px;">
                <p style="margin:0 0 6px;font-size:16px;font-weight:700;color:#FFFFFF;">${escapeHtml(params.itemTitle)}</p>
                <p style="margin:0 0 12px;font-size:13px;color:#94A3B8;">Dates: <strong style="color:#F8FAFC;">${escapeHtml(params.startDate)} → ${escapeHtml(params.endDate)}</strong></p>
                <p style="margin:0;font-size:14px;color:#CBD5E1;">Your Split Share (incl. Escrow): <strong style="color:#34D399;font-size:18px;">${params.shareAmount} MAD</strong></p>
              </div>
              <a href="${escapeHtml(params.inviteUrl)}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:linear-gradient(135deg,#E84393 0%,#F97316 100%);color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">
                Review &amp; Accept Invite →
              </a>
              <p style="margin:24px 0 0;font-size:12px;color:#64748B;line-height:1.5;">
                For your security, sign in with the invited email address to view details and pay your share before the hold expires.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const authHeader = req.headers.get('Authorization') || '';

    if (!supabaseUrl || !anonKey || !authHeader) {
      return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
    }

    const body = await req.json();
    const invites = Array.isArray(body?.invites) ? body.invites.slice(0, 6) : [];
    const bookingCode = String(body?.booking_code || 'LOOPA');
    const itemTitle = String(body?.item_title || 'LOOPA Rental');
    const startDate = String(body?.start_date || '');
    const endDate = String(body?.end_date || '');
    const organizerName = String(body?.organizer_name || 'Your friend');
    const appOrigin = String(body?.app_origin || 'https://loopa.ma').replace(/\/+$/, '');
    const resendKey = Deno.env.get('RESEND_API_KEY') || '';
    const fromEmail = Deno.env.get('LOOPA_FROM_EMAIL') || 'LOOPA <noreply@loopa.ma>';

    for (const inv of invites) {
      const email = String(inv?.email || '').trim().toLowerCase();
      const token = String(inv?.token || '').trim();
      const shareAmount = Number(inv?.share_amount || 0);
      if (!email || !token) continue;

      const inviteUrl = `${appOrigin}/group-invite/${encodeURIComponent(token)}`;
      if (resendKey) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject: `${organizerName} invited you to split "${itemTitle}" on LOOPA`,
            html: buildInviteHtml({
              organizerName,
              itemTitle,
              bookingCode,
              startDate,
              endDate,
              shareAmount,
              inviteUrl,
            }),
          }),
        });
      }
    }

    // Neutral response: never disclose whether invited emails have existing accounts
    return jsonResponse({
      ok: true,
      message: 'Invitations have been sent.',
      dispatched: invites.length,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
