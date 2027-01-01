import { adminSupabase } from '@/lib/serverAuth';

export const VERIFICATION_BUCKET = 'verification_docs';
export const RECEIPT_BUCKET = 'errand_receipts';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export function extractImageExt(file: File): string {
  const ext = file.name?.split('.').pop()?.toLowerCase();
  if (ext && ['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return ext;
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'jpg';
}

export async function ensurePrivateImageBucket(bucketName: string) {
  const { data: existing } = await adminSupabase.storage.getBucket(bucketName);
  if (existing) return;

  await adminSupabase.storage.createBucket(bucketName, {
    public: false,
    fileSizeLimit: MAX_IMAGE_BYTES,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });
}

/**
 * Resolves either an external https:// URL (passed through untouched) or a private
 * Supabase Storage path into a short-lived signed URL.
 */
export async function resolveSignedStorageUrl(
  defaultBucket: string,
  rawValue?: string | null,
  ttlSeconds: number = 3600,
): Promise<string | null> {
  if (!rawValue) return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  let bucket = defaultBucket;
  let path = trimmed;

  // Support optional explicit bucket prefix (e.g. "verification_docs:uid/selfie.jpg")
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && !trimmed.startsWith('/')) {
    bucket = trimmed.slice(0, colonIdx);
    path = trimmed.slice(colonIdx + 1);
  }
  path = path.replace(/^\/+/, '');
  if (!path) return null;

  const { data, error } = await adminSupabase.storage
    .from(bucket)
    .createSignedUrl(path, ttlSeconds);

  if (error || !data?.signedUrl) {
    return null;
  }

  return data.signedUrl;
}
