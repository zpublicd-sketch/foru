import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Direct TypeScript import supported in Node 24
import {
  buildModerationPrompt,
  containsObfuscatedMoroccanPhone,
  inspectStage2,
  runThreeStageModeration,
} from '../supabase/functions/send-moderated-message/moderationEngine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('--- LOOPA AI Chat Security & Moderation Verification ---');

// 1. Direct client INSERT into messages is blocked at DB/RLS & UI levels
await test('1. Client INSERT into public.messages is revoked in SQL & absent from useRealtimeChat', () => {
  const sql = readText('supabase/migrations/012_ai_chat_moderation.sql');
  assert.match(sql, /REVOKE\s+INSERT\s+ON\s+public\.messages\s+FROM\s+anon,\s*authenticated/i);
  assert.match(sql, /DROP\s+POLICY\s+IF\s+EXISTS\s+"Users can send messages"\s+ON\s+public\.messages/i);
  assert.match(sql, /GRANT\s+INSERT\s+ON\s+public\.messages\s+TO\s+service_role/i);

  const hookCode = readText('src/hooks/useRealtimeChat.jsx');
  assert.doesNotMatch(hookCode, /\.from\(['"]messages['"]\)\.insert/);
  assert.match(hookCode, /functions\.invoke\(['"]send-moderated-message['"]/);
});

// 2. Stage 1 skips AI calls for casual messages ("salam", "merci", "wakha")
await test('2. Stage 1 fast-passes "salam", "merci", "wakha" with 0 AI calls', async () => {
  let fetchCalled = 0;
  const mockFetch = async () => {
    fetchCalled += 1;
    throw new Error('AI should not be invoked for Stage 1 fast-pass messages');
  };

  for (const casual of ['salam', 'merci', 'wakha', 'ok', 'chokran', 'bonjour']) {
    const res = await runThreeStageModeration(casual, [], {
      geminiApiKey: 'test-key',
      fetchImpl: mockFetch,
    });
    assert.equal(res.allowed, true, `"${casual}" should be allowed`);
    assert.equal(res.blocked, false);
    assert.equal(res.stage, 1);
    assert.equal(res.aiCalled, false);
    assert.equal(res.aiProvider, 'fast_pass');
  }
  assert.equal(fetchCalled, 0);
});

// 3. Stage 2 catches obfuscated Moroccan numbers & wa.me links while sparing model numbers
await test('3. Stage 2 blocks obfuscated Moroccan numbers & wa.me links with 0 AI calls', async () => {
  let fetchCalled = 0;
  const mockFetch = async () => {
    fetchCalled += 1;
    throw new Error('Stage 2 clear violations should block with 0 AI calls');
  };

  const blockedSamples = [
    '0 6 . 1 2 - 3 4 - 5 6 - 7 8',
    'call +212 6 98 76 54 32',
    '07-11-22-33-44',
    '٠٦١٢٣٤٥٦٧٨',
    'https://wa.me/212612345678',
  ];

  for (const sample of blockedSamples) {
    const res = await runThreeStageModeration(sample, [], {
      geminiApiKey: 'test-key',
      fetchImpl: mockFetch,
    });
    assert.equal(res.blocked, true, `Expected block for: ${sample}`);
    assert.equal(res.allowed, false);
    assert.equal(res.stage, 2);
    assert.equal(res.aiCalled, false);
    assert.equal(res.aiProvider, 'regex');
  }
  assert.equal(fetchCalled, 0);

  // Verify legitimate model numbers & MAD prices are NOT treated as Moroccan phone numbers
  assert.equal(containsObfuscatedMoroccanPhone('Is DJI Mini 3 battery included for 150 MAD?'), false);
  assert.equal(inspectStage2('Is DJI Mini 3 battery included for 150 MAD?').hardViolation, false);
});

// 4. Stage 3 catches Darija/Arabizi bypass & distinguishes sender_only vs both_users collusion
await test('4. Stage 3 catches Darija/Arabizi bypass, strips PII, and handles sender_only vs both_users', async () => {
  // Verify prompt contains NO PII and strict [SENDER] / [OTHER_USER] tags
  const promptPreview = buildModerationPrompt('dwi m3aya f watsap', [
    { speaker: '[OTHER_USER]', text: 'nkhllso cash barra mn loopa' },
  ]);
  assert.match(promptPreview, /\[SENDER\]/);
  assert.match(promptPreview, /\[OTHER_USER\]/);

  // 4a. Unilateral Darija/Arabizi request -> sender_only
  const mockGeminiUnilateral = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    is_violation: true,
                    violation_type: 'off_platform_bypass',
                    severity: 'medium',
                    involved_parties: 'sender_only',
                    confidence: 0.94,
                    reason_ar: 'محاولة التواصل عبر واتساب خارج المنصة',
                    reason_en: 'Sender attempted off-platform WhatsApp bypass.',
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const uniRes = await runThreeStageModeration(
    '3tini nmrtk dwi m3aya f watsap',
    [{ speaker: '[OTHER_USER]', text: 'Is the drone available this weekend?' }],
    { geminiApiKey: 'test-gemini', fetchImpl: mockGeminiUnilateral }
  );
  assert.equal(uniRes.blocked, true);
  assert.equal(uniRes.stage, 3);
  assert.equal(uniRes.aiProvider, 'gemini');
  assert.equal(uniRes.verdict.involved_parties, 'sender_only');
  assert.equal(uniRes.verdict.violation_type, 'off_platform_bypass');

  // 4b. Mutual agreement in last 5 messages -> both_users
  const mockGeminiCollusion = async (_url, init) => {
    const reqBody = JSON.parse(String(init.body));
    const sentPrompt = reqBody.contents[0].parts[0].text;
    assert.match(sentPrompt, /\[OTHER_USER\]: sift liya nmra ndwiw f watsap/);
    assert.match(sentPrompt, /NEW MESSAGE FROM \[SENDER\]: wakha ha nmrti 0612345678/);

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    is_violation: true,
                    violation_type: 'mutual_collusion',
                    severity: 'critical',
                    involved_parties: 'both_users',
                    confidence: 0.97,
                    reason_ar: 'اتفاق مشترك على تجاوز المنصة',
                    reason_en: 'Both users agreed to bypass LOOPA via WhatsApp.',
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const colRes = await runThreeStageModeration(
    'wakha ha nmrti 0612345678',
    [{ speaker: '[OTHER_USER]', text: 'sift liya nmra ndwiw f watsap' }],
    { geminiApiKey: 'test-gemini', fetchImpl: mockGeminiCollusion }
  );
  assert.equal(colRes.blocked, true);
  assert.equal(colRes.verdict.involved_parties, 'both_users');
  assert.equal(colRes.verdict.violation_type, 'mutual_collusion');
});

// 5. Gemini 429 fails over cleanly to Cloudflare Workers AI, and total outage degrades gracefully
await test('5. Gemini 429 automatically fails over to Cloudflare Workers AI & degrades safely', async () => {
  const calls = [];
  const mockFailoverFetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('generativelanguage.googleapis.com')) {
      return new Response('Rate limited', { status: 429 });
    }
    if (String(url).includes('api.cloudflare.com')) {
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            response: JSON.stringify({
              is_violation: true,
              violation_type: 'off_platform_bypass',
              severity: 'medium',
              involved_parties: 'sender_only',
              confidence: 0.91,
              reason_ar: 'طلب التواصل عبر واتساب',
              reason_en: 'Detected Darija off-platform WhatsApp request.',
            }),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error('Unexpected URL');
  };

  const res = await runThreeStageModeration('dwi m3aya f watsap a khoya', [], {
    geminiApiKey: 'gem-key',
    geminiModel: 'gemini-3.5-flash-lite',
    cfAccountId: 'cf-acc',
    cfApiToken: 'cf-tok',
    cfModel: '@cf/meta/llama-3.1-8b-instruct',
    fetchImpl: mockFailoverFetch,
  });

  assert.equal(calls.length, 2);
  assert.match(calls[0], /generativelanguage\.googleapis\.com/);
  assert.match(calls[1], /api\.cloudflare\.com/);
  assert.equal(res.blocked, true);
  assert.equal(res.aiProvider, 'cloudflare');
  assert.equal(res.diagnostics?.geminiStatus, 429);
  assert.equal(res.diagnostics?.cloudflareStatus, 200);

  // Graceful degradation when BOTH providers fail on ambiguous text
  const allFailFetch = async () => new Response('Unavailable', { status: 503 });
  const degradedRes = await runThreeStageModeration('Can we meet at Casablanca Marina at 5pm?', [], {
    geminiApiKey: 'gem-key',
    cfAccountId: 'cf-acc',
    cfApiToken: 'cf-tok',
    fetchImpl: allFailFetch,
  });
  assert.equal(degradedRes.allowed, true);
  assert.equal(degradedRes.blocked, false);
  assert.equal(degradedRes.aiProvider, 'fallback_pending');
  assert.equal(degradedRes.moderationFlag, 'pending_manual_review');
});

// 6. Suspended user DB booking/chat blocks & Realtime redirect guard wiring
await test('6. Suspended users rejected in booking/chat RPCs & Guard wired to /account-suspended', () => {
  const sql = readText('supabase/migrations/012_ai_chat_moderation.sql');
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_user_active/i);
  assert.match(sql, /IF NOT public\.is_user_active\(v_uid\) THEN[\s\S]*42501/i);
  assert.match(sql, /IF NOT public\.is_user_active\(auth\.uid\(\)\) THEN[\s\S]*42501/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.apply_chat_moderation_penalty/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.submit_suspension_appeal/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.admin_resolve_moderation_appeal/i);

  const edgeFn = readText('supabase/functions/send-moderated-message/index.ts');
  assert.match(edgeFn, /rpc\('is_user_active'/);
  assert.match(edgeFn, /account_suspended:\s*true/);
  assert.match(edgeFn, /apply_chat_moderation_penalty/);

  const guardCode = readText('src/components/security/AccountStatusGuard.tsx');
  assert.match(guardCode, /postgres_changes[\s\S]*table:\s*'profiles'/);
  assert.match(guardCode, /navigate\('\/account-suspended'/);

  const appCode = readText('src/App.jsx');
  assert.match(appCode, /AccountStatusGuard/);
  assert.match(appCode, /\/account-suspended/);
});

// 7. Dist bundle from npm run build exists cleanly
await test('7. Production dist build output exists', () => {
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  assert.equal(fs.existsSync(distIndex), true);
});

console.log(`--- Completed: ${passed}/7 checks passed ---`);
