import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Bypass Web Locks API across tabs/StrictMode/HMR to prevent session hangs
        lock: async (_name, _acquireTimeout, fn) => await fn(),
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export function validateImageFile(file) {
  if (!file) throw new Error('No image file selected.');
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Invalid file type. Only JPG, PNG, WebP, GIF, and AVIF images are allowed.');
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit.');
  }
}

export async function uploadToBucket(bucket, file, folder = 'uploads') {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
  validateImageFile(file);

  const ext = MIME_TO_EXT[file.type] || 'jpg';
  const safeFolder = String(folder || 'uploads').replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(filePath, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;

  // Private bucket: store object path only; access exclusively via 1-hour Signed URLs
  if (bucket === 'kyc-docs') {
    return filePath;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function resolveKycUrl(storedUrl) {
  if (!storedUrl) return '';
  if (!supabase) return storedUrl;

  let objectPath = '';
  const marker = '/kyc-docs/';
  const idx = storedUrl.indexOf(marker);
  if (idx !== -1) {
    objectPath = decodeURIComponent(storedUrl.slice(idx + marker.length).split('?')[0]);
  } else if (!storedUrl.startsWith('http')) {
    objectPath = storedUrl.replace(/^\/+/, '');
  }

  if (objectPath) {
    const { data, error } = await supabase.storage.from('kyc-docs').createSignedUrl(objectPath, 3600);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }

  return storedUrl;
}

export async function fetchPublicProfilesMap(userIds = []) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  if (!supabase || uniqueIds.length === 0) return {};

  const { data, error } = await supabase
    .from('public_profiles')
    .select('id, full_name, avatar_url, city, neighborhood, bio, verified_owner, rating_avg, total_rentals, role, business_name, business_category, created_at')
    .in('id', uniqueIds);

  if (!error && Array.isArray(data)) {
    return Object.fromEntries(data.map((row) => [row.id, row]));
  }
  return {};
}
