import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  AnonymizedContextMessage,
  runThreeStageModeration,
} from './moderationEngine.ts';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
    const anonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ ok: false, error: 'Supabase secrets not configured' }, 500);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ ok: false, error: 'Authentication required' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user?.id) {
      return jsonResponse({ ok: false, error: 'Invalid or expired session' }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const conversationId = body?.conversation_id ? String(body.conversation_id).trim() : null;
    const bookingId = body?.booking_id ? String(body.booking_id).trim() : null;
    const receiverId = body?.receiver_id ? String(body.receiver_id).trim() : '';
    const content = String(body?.content ?? '').trim();
    const messageType = String(body?.message_type || 'text').trim() || 'text';
    const attachmentUrl = String(body?.attachment_url || '').trim();
    const requestedAdminFlag = Boolean(body?.is_admin_message);

    if (!content) {
      return jsonResponse({ ok: false, error: 'Message content cannot be empty' }, 400);
    }
    if (!conversationId && !bookingId) {
      return jsonResponse({ ok: false, error: 'conversation_id or booking_id is required' }, 400);
    }
    if (!receiverId) {
      return jsonResponse({ ok: false, error: 'receiver_id is required' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Verify sender profile and active account check
    const { data: senderProfile } = await adminClient
      .from('profiles')
      .select('id, role, account_status, suspended_until, suspension_reason')
      .eq('id', user.id)
      .maybeSingle();

    const { data: isActive } = await adminClient.rpc('is_user_active', { p_uid: user.id });
    if (isActive === false) {
      return jsonResponse({
        ok: false,
        blocked: true,
        account_suspended: true,
        violation_type: 'off_platform_bypass',
        severity: 'high',
        reason_en:
          senderProfile?.suspension_reason ||
          'Your account is currently suspended and cannot send messages.',
        reason_ar:
          senderProfile?.suspension_reason ||
          'حسابك موقوف حالياً ولا يمكنك إرسال الرسائل.',
      });
    }

    const isSenderAdmin = senderProfile?.role === 'admin';

    // Validate thread participation & check freeze status
    let convIsAdminThread = false;
    let convIsFrozen = false;
    let convFrozenReason = '';

    if (conversationId) {
      const { data: conv } = await adminClient
        .from('conversations')
        .select('id, participant_a, participant_b, is_admin_thread, is_frozen, frozen_reason')
        .eq('id', conversationId)
        .maybeSingle();

      if (!conv) {
        return jsonResponse({ ok: false, error: 'Conversation not found' }, 404);
      }
      if (!isSenderAdmin && conv.participant_a !== user.id && conv.participant_b !== user.id) {
        return jsonResponse({ ok: false, error: 'Forbidden: not a conversation participant' }, 403);
      }
      convIsAdminThread = Boolean(conv.is_admin_thread);
      convIsFrozen = Boolean(conv.is_frozen);
      convFrozenReason = conv.frozen_reason || '';
    } else if (bookingId) {
      const { data: booking } = await adminClient
        .from('bookings')
        .select('id, renter_id, owner_id')
        .eq('id', bookingId)
        .maybeSingle();

      if (!booking) {
        return jsonResponse({ ok: false, error: 'Booking not found' }, 404);
      }
      if (!isSenderAdmin && booking.renter_id !== user.id && booking.owner_id !== user.id) {
        return jsonResponse({ ok: false, error: 'Forbidden: not a booking participant' }, 403);
      }
    }

    if (convIsFrozen && !isSenderAdmin) {
      return jsonResponse({
        ok: false,
        blocked: true,
        conversation_frozen: true,
        violation_type: 'mutual_collusion',
        severity: 'high',
        reason_en:
          convFrozenReason ||
          'This conversation is frozen due to a LOOPA Trust & Safety violation.',
        reason_ar:
          convFrozenReason ||
          'تم تجميد هذه المحادثة بسبب مخالفة قواعد الأمان في LOOPA.',
      });
    }

    // Official Admin Support replies bypass content filtering while staying logged in DB
    if (isSenderAdmin || convIsAdminThread) {
      const insertPayload: Record<string, unknown> = {
        sender_id: user.id,
        receiver_id: receiverId,
        content,
        message_type: isSenderAdmin || requestedAdminFlag ? 'admin' : 'text',
        attachment_url: attachmentUrl,
        is_admin_message: true,
        is_blocked: false,
        moderation_flag: 'admin_exempt',
        ...(conversationId ? { conversation_id: conversationId } : {}),
        ...(bookingId ? { booking_id: bookingId } : {}),
      };

      const { data: inserted, error: insertErr } = await adminClient
        .from('messages')
        .insert(insertPayload)
        .select('*')
        .single();

      if (insertErr) {
        return jsonResponse({ ok: false, error: insertErr.message }, 500);
      }

      return jsonResponse({
        ok: true,
        blocked: false,
        stage: 1,
        ai_provider: 'admin_exempt',
        message: inserted,
      });
    }

    // Fetch last 5 messages of this thread cleanly (anonymized speakers, zero PII)
    let histQuery = adminClient
      .from('messages')
      .select('sender_id, content')
      .eq('is_blocked', false)
      .order('created_at', { ascending: false })
      .limit(5);

    histQuery = conversationId
      ? histQuery.eq('conversation_id', conversationId)
      : histQuery.eq('booking_id', bookingId);

    const { data: historyRows } = await histQuery;
    const recentHistory: AnonymizedContextMessage[] = (Array.isArray(historyRows) ? [...historyRows].reverse() : [])
      .filter((row) => typeof row.content === 'string' && !row.content.startsWith('[IMG]'))
      .map((row) => ({
        speaker: row.sender_id === user.id ? '[SENDER]' : '[OTHER_USER]',
        text: String(row.content || '').slice(0, 400),
      }));

    // Run 3-Stage Cost-Free AI Moderation Funnel
    const modResult = await runThreeStageModeration(content, recentHistory, {
      geminiApiKey: Deno.env.get('GEMINI_API_KEY') ?? '',
      geminiModel: Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite',
      cfAccountId: Deno.env.get('CF_ACCOUNT_ID') ?? '',
      cfApiToken: Deno.env.get('CF_API_TOKEN') ?? '',
      cfModel: Deno.env.get('CF_MODEL') || '@cf/meta/llama-3.1-8b-instruct',
    });

    if (modResult.blocked) {
      const { data: penaltyResult } = await adminClient.rpc('apply_chat_moderation_penalty', {
        p_conversation_id: conversationId,
        p_sender_id: user.id,
        p_receiver_id: receiverId,
        p_violation_type: modResult.verdict.violation_type,
        p_severity: modResult.verdict.severity,
        p_involved_parties: modResult.verdict.involved_parties,
        p_original_content: content,
        p_ai_provider: modResult.aiProvider,
        p_ai_confidence: modResult.verdict.confidence,
        p_ai_reasoning: modResult.verdict.reason_en || modResult.verdict.reason_ar,
      });

      const senderOutcome = Array.isArray(penaltyResult?.outcomes)
        ? penaltyResult.outcomes.find((o: { user_id?: string }) => o.user_id === user.id)
        : null;

      const strikes = Number(senderOutcome?.strikes || 1);
      const maxStrikes = 3;
      const statusOut = senderOutcome?.account_status || senderProfile?.account_status || 'warned';
      const strikeBadge =
        statusOut === 'banned'
          ? `Account Banned — ${strikes} strikes`
          : statusOut === 'suspended'
            ? `Suspended 7d — ${strikes}/${maxStrikes} strikes`
            : `Warning ${Math.min(strikes, maxStrikes)}/${maxStrikes}`;
      const safePlaceholderText = `🛡️ Message removed by LOOPA AI Safety — ${modResult.verdict.reason_en} (${strikeBadge})`;

      const { data: maskedRow } = await adminClient
        .from('messages')
        .insert({
          sender_id: user.id,
          receiver_id: receiverId,
          content: safePlaceholderText,
          message_type: 'system',
          attachment_url: '',
          is_admin_message: false,
          is_blocked: false,
          moderation_flag: 'masked_removed',
          ...(conversationId ? { conversation_id: conversationId } : {}),
          ...(bookingId ? { booking_id: bookingId } : {}),
        })
        .select('*')
        .single();

      return jsonResponse({
        ok: false,
        blocked: true,
        masked_removed: Boolean(maskedRow),
        masked_message: maskedRow || null,
        strikes,
        max_strikes: maxStrikes,
        strikes_remaining: Math.max(0, maxStrikes - strikes),
        stage: modResult.stage,
        ai_provider: modResult.aiProvider,
        violation_type: modResult.verdict.violation_type,
        severity: modResult.verdict.severity,
        involved_parties: modResult.verdict.involved_parties,
        reason_en: modResult.verdict.reason_en,
        reason_ar: modResult.verdict.reason_ar,
        account_status: statusOut,
        action_taken: penaltyResult?.action_taken || 'warned_blocked',
      });
    }

    // Message passed moderation — insert securely via service_role
    const safeMessageType = ['text', 'system', 'otp_event', 'dispute'].includes(messageType)
      ? messageType
      : 'text';

    const { data: inserted, error: insertErr } = await adminClient
      .from('messages')
      .insert({
        sender_id: user.id,
        receiver_id: receiverId,
        content,
        message_type: safeMessageType,
        attachment_url: attachmentUrl,
        is_admin_message: false,
        is_blocked: false,
        moderation_flag: modResult.moderationFlag,
        ...(conversationId ? { conversation_id: conversationId } : {}),
        ...(bookingId ? { booking_id: bookingId } : {}),
      })
      .select('*')
      .single();

    if (insertErr) {
      return jsonResponse({ ok: false, error: insertErr.message }, 500);
    }

    return jsonResponse({
      ok: true,
      blocked: false,
      stage: modResult.stage,
      ai_provider: modResult.aiProvider,
      moderation_flag: modResult.moderationFlag,
      message: inserted,
    });
  } catch (err) {
    console.error('[send-moderated-message] Error:', err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Moderation gateway error' },
      500
    );
  }
});
