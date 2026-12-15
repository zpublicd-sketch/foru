import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getPickupNotePlaceholder,
  validatePickupNote,
} from '../src/utils/pickupNoteGuard.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('--- LOOPA Private Pickup Note Hardening Verification ---');

test('1. 014_secure_pickup_note.sql enables RLS, checks confirmed/active solo & group bookings, is_user_active, and trigger', () => {
  const sql = readText('supabase/migrations/014_secure_pickup_note.sql');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.item_pickup_instructions/i);
  assert.match(sql, /ALTER TABLE public\.item_pickup_instructions ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL ON public\.item_pickup_instructions FROM anon/i);
  assert.match(sql, /b\.status IN \('confirmed', 'active'\)/i);
  assert.match(sql, /gr\.status = 'confirmed'[\s\S]*grp\.user_id = auth\.uid\(\)[\s\S]*grp\.status = 'paid'/i);
  assert.match(sql, /public\.is_user_active\(auth\.uid\(\)\)/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.validate_pickup_note_content\(\)/i);
  assert.match(sql, /BEFORE INSERT OR UPDATE ON public\.item_pickup_instructions/i);
  assert.match(sql, /USING ERRCODE = '22023'/i);
});

test('2. validatePickupNote blocks obfuscated Moroccan numbers, wa.me, واتساب, بدون عمولة, and allows safe notes', () => {
  const blockedSamples = [
    '0 6 . 1 2 . 3 4 . 5 6 . 7 8',
    '٠٦١٢٣٤٥٦٧٨',
    'call +212 6 98 76 54 32',
    'message me on https://wa.me/212612345678',
    'تواصل معي على واتساب للمكان',
    'الدفع كاش بدون عمولة عند التسليم',
    'pay cash outside hors site',
  ];

  for (const bad of blockedSamples) {
    const errAr = validatePickupNote(bad, 'ar');
    const errEn = validatePickupNote(bad, 'en');
    assert.ok(errAr && errAr.length > 0, `Expected AR block for: ${bad}`);
    assert.ok(errEn && errEn.length > 0, `Expected EN block for: ${bad}`);
  }

  const safeNotes = [
    'قرب مدخل توين سنتر، أرسل رسالة في شات LOOPA قبل 15 دقيقة',
    'قرب مدخل توين سنتر، أرسل رسالة في شات LOOPA قبل الوصول بـ 15 دقيقة',
    "Près de l'entrée Twin Center, envoyez un message sur le chat LOOPA 15 min avant",
    'Near Twin Center entrance, Gate B, floor 2. Message me on LOOPA chat 15 mins prior.',
    '',
  ];

  for (const good of safeNotes) {
    assert.equal(validatePickupNote(good, 'ar'), null, `Expected safe AR pass for: ${good}`);
    assert.equal(validatePickupNote(good, 'en'), null, `Expected safe EN pass for: ${good}`);
  }
});

test('3. ItemDetailPage.jsx never queries item_pickup_instructions or pickup_note', () => {
  const detail = readText('src/pages/ItemDetailPage.jsx');
  assert.doesNotMatch(detail, /item_pickup_instructions/);
  assert.doesNotMatch(detail, /\bpickup_note\b/);
  assert.doesNotMatch(detail, /\bprivate_pickup_notes\b/);
});

test('4. Publish/Edit form uses getPickupNotePlaceholder & persists via item_pickup_instructions; ActiveLoopsPanel displays unlocked note', () => {
  const step3 = readText('src/components/listing/Step3LocationAvailability.tsx');
  assert.match(step3, /getPickupNotePlaceholder/);
  assert.match(step3, /validatePickupNote/);
  assert.match(step3, /PICKUP_NOTE_MAX_LENGTH/);

  const listPage = readText('src/pages/ListItemPage.jsx');
  assert.match(listPage, /\.from\('item_pickup_instructions'\)/);
  assert.match(listPage, /\.upsert\(/);
  assert.match(listPage, /validatePickupNote/);

  const loops = readText('src/components/dashboard/ActiveLoopsPanel.jsx');
  assert.match(loops, /\.from\('item_pickup_instructions'\)/);
  assert.match(loops, /pickupInstruction/);

  assert.match(getPickupNotePlaceholder('ar'), /LOOPA/);
  assert.match(getPickupNotePlaceholder('fr'), /LOOPA/);
  assert.match(getPickupNotePlaceholder('en'), /LOOPA/);
});

console.log(`--- Completed: ${passed}/4 checks passed ---`);
