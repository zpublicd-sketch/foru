import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

function getEnvVar(name, envMap) {
  return (process.env[name] ?? envMap[name] ?? '').trim();
}

const envFromFile = {
  ...loadEnvFile(path.join(ROOT_DIR, '.env')),
  ...loadEnvFile(path.join(ROOT_DIR, '.env.local')),
};

const accessToken = getEnvVar('SUPABASE_ACCESS_TOKEN', envFromFile);
const projectRef = getEnvVar('SUPABASE_PROJECT_REF', envFromFile);

const missing = [];
if (!accessToken) missing.push('SUPABASE_ACCESS_TOKEN');
if (!projectRef) missing.push('SUPABASE_PROJECT_REF');

if (missing.length > 0) {
  console.error(`\nMissing required environment variable(s): ${missing.join(', ')}\n`);
  console.error('Add them to your .env file (which is gitignored) or export them in your shell:');
  if (!accessToken) {
    console.error(
      '  - SUPABASE_ACCESS_TOKEN: Generate a Personal Access Token at https://supabase.com/dashboard/account/tokens'
    );
  }
  if (!projectRef) {
    console.error(
      '  - SUPABASE_PROJECT_REF: Found in Supabase Dashboard -> Project Settings -> General -> Reference ID (or the subdomain of VITE_SUPABASE_URL)'
    );
  }
  console.error('');
  process.exit(1);
}

const candidateDirs = [
  path.join(ROOT_DIR, 'supabase', 'email-templates'),
  path.join(ROOT_DIR, 'email-templates'),
];
const templatesDir = candidateDirs.find((dir) => fs.existsSync(dir));

if (!templatesDir) {
  console.error('Could not find email templates directory (checked supabase/email-templates and email-templates).');
  process.exit(1);
}

const TEMPLATE_MAP = [
  ['confirm-signup.html', 'mailer_templates_confirmation_content'],
  ['invite-user.html', 'mailer_templates_invite_content'],
  ['magic-link.html', 'mailer_templates_magic_link_content'],
  ['change-email.html', 'mailer_templates_email_change_content'],
  ['reset-password.html', 'mailer_templates_recovery_content'],
  ['reauthentication.html', 'mailer_templates_reauthentication_content'],
];

const payload = {};
for (const [filename, configKey] of TEMPLATE_MAP) {
  const fullPath = path.join(templatesDir, filename);
  if (!fs.existsSync(fullPath)) {
    console.error(`Missing template file: ${fullPath}`);
    process.exit(1);
  }
  payload[configKey] = fs.readFileSync(fullPath, 'utf8');
}

const endpoint = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/config/auth`;

try {
  console.log(`Syncing ${TEMPLATE_MAP.length} email templates from ${path.relative(ROOT_DIR, templatesDir)} -> project ${projectRef}...`);
  const response = await fetch(endpoint, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const responseText = await response.text();
  if (!response.ok) {
    console.error(`Supabase Management API error (${response.status} ${response.statusText}):`);
    console.error(responseText || '(empty response body)');
    process.exit(1);
  }

  console.log('\nSuccessfully synced all 6 Supabase Auth email templates:');
  for (const [filename, configKey] of TEMPLATE_MAP) {
    console.log(`  ✓ ${filename} -> ${configKey}`);
  }
  console.log('');
} catch (err) {
  console.error('Failed to sync email templates:', err?.message || err);
  process.exit(1);
}
