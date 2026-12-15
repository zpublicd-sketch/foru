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

const MAX_OG_SAFE_BYTES = 260 * 1024;

async function optimizeItemPhotoForOg(file) {
  if (typeof document === 'undefined') return file;
  // Already a compact JPEG suitable for instant Open Graph / WhatsApp previews
  if (file.type === 'image/jpeg' && file.size <= MAX_OG_SAFE_BYTES) {
    return file;
  }

  let bitmap = null;
  let objectUrl = '';
  try {
    let width = 0;
    let height = 0;
    let source = null;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      source = bitmap;
    } else {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      source = img;
    }

    if (!width || !height) return file;

    const maxEdge = 1200;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // Fill white backdrop so transparent PNG/WebP logos convert cleanly to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const encodeJpeg = (quality) =>
      new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality));

    let blob = await encodeJpeg(0.84);
    if (blob && blob.size > MAX_OG_SAFE_BYTES) {
      blob = await encodeJpeg(0.7);
    }
    if (!blob) return file;

    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadToBucket(bucket, file, folder = 'uploads') {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
  validateImageFile(file);

  const uploadPayload = bucket === 'item-photos' ? await optimizeItemPhotoForOg(file) : file;
  const ext = MIME_TO_EXT[uploadPayload.type] || 'jpg';
  const safeFolder = String(folder || 'uploads').replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(filePath, uploadPayload, {
    cacheControl: '31536000',
    contentType: uploadPayload.type,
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
