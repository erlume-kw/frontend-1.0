// Image delivery optimisation.
//
// We were serving full-size originals, which burned through image bandwidth.
// This helper rewrites a delivery URL on the fly so the CDN returns a
// right-sized, modern-format copy instead (WebP/AVIF, width-capped, never
// upscaled — so proportions and resolution are preserved).
//
// It is HOST-AWARE, which makes the Cloudinary → Cloudflare R2 migration safe
// and incremental:
//
//   • Cloudflare-hosted images (R2 behind a Cloudflare zone, e.g.
//     img.erlume.com.kw) → Cloudflare Image Resizing via a /cdn-cgi/image/ path.
//     Enabled by setting NEXT_PUBLIC_IMAGE_HOST to that host.
//   • Cloudinary URLs (legacy / pre-migration) → Cloudinary transform params.
//   • Anything else (local /images/*, legacy Airtable, blob/data) → untouched.
//
// Because it keys off the URL's own host, both can be live at once: already-
// migrated URLs get Cloudflare resizing while the rest still get Cloudinary.
// Cut-over is just repointing stored URLs + setting NEXT_PUBLIC_IMAGE_HOST; no
// code change, and nothing breaks if a URL hasn't been migrated yet.
//
// Originals are never renamed or deleted — this is purely a read-time transform.

// The Cloudflare zone that serves our images (R2 custom domain). Empty until the
// bucket + domain are live, so by default only the Cloudinary path runs.
// NEXT_PUBLIC_* is inlined at build time, so this works in client components.
const CF_IMAGE_HOST = (process.env.NEXT_PUBLIC_IMAGE_HOST ?? '').trim();

const CLOUDINARY_UPLOAD_MARKER = '/image/upload/';

// ─── Cloudflare Image Resizing ───────────────────────────────────────────────
// https://img.erlume.com.kw/erlume/bag.jpg
//   → https://img.erlume.com.kw/cdn-cgi/image/fit=scale-down,width=800,format=auto/erlume/bag.jpg
// fit=scale-down is the equivalent of Cloudinary's c_limit: only ever shrinks,
// never upscales, and keeps the aspect ratio.
function cloudflareResize(url: string, width: number): string {
  try {
    const u = new URL(url);
    if (u.pathname.startsWith('/cdn-cgi/image/')) return url; // already resized
    const opts = `fit=scale-down,width=${width},format=auto`;
    u.pathname = `/cdn-cgi/image/${opts}${u.pathname}`;
    return u.toString();
  } catch {
    return url;
  }
}

// ─── Cloudinary transforms ───────────────────────────────────────────────────
function cloudinaryTransform(width: number): string {
  return `f_auto,q_auto,c_limit,w_${width}`;
}

// Does this path segment look like a Cloudinary transformation component
// (e.g. "c_crop,w_1000,h_1333,x_0,y_200") rather than a version ("v123") or a
// public-id folder ("erlume")?
const TRANSFORM_SEG = /(^|,)(c|w|h|x|y|f|q|e|a|dpr|ar|g|b|r|l|co|o|fl|t|z|d)_/;

function cloudinaryResize(url: string, width: number): string {
  const at = url.indexOf(CLOUDINARY_UPLOAD_MARKER);
  if (at === -1) return url; // not an image-delivery URL (video, fetch, etc.)

  const head = url.slice(0, at + CLOUDINARY_UPLOAD_MARKER.length);
  const rest = url.slice(at + CLOUDINARY_UPLOAD_MARKER.length);
  const firstSeg = rest.split('/')[0] ?? '';

  // Signed / strictly-transformed delivery: the signature is computed over the
  // URL, so injecting a transform would invalidate it. Leave these alone.
  if (firstSeg.startsWith('s--')) return url;

  const transform = cloudinaryTransform(width);

  if (TRANSFORM_SEG.test(firstSeg)) {
    // Already has a transformation (e.g. a backoffice crop/position). If it's
    // already one of ours, don't double it. Otherwise CHAIN ours AFTER it so the
    // existing crop runs first and our resize/format second — order matters.
    if (/(^|,)(f_auto|q_auto)(,|$)/.test(firstSeg)) return url;
    const tail = rest.slice(firstSeg.length); // includes the leading "/"
    return `${head}${firstSeg}/${transform}${tail}`;
  }

  // First segment is a version or the public id — insert our transform ahead of it.
  return `${head}${transform}/${rest}`;
}

// ─── Public API ──────────────────────────────────────────────────────────────
export function optimizeImage(url: string, width?: number): string;
export function optimizeImage(url: string | undefined | null, width?: number): string | undefined;
export function optimizeImage(url: string | undefined | null, width = 800): string | undefined {
  if (!url || typeof url !== 'string') return url ?? undefined;

  // Cloudflare-hosted (R2): use Image Resizing once the host is configured.
  if (CF_IMAGE_HOST && url.includes(CF_IMAGE_HOST)) return cloudflareResize(url, width);

  // Cloudinary (legacy / during migration): transform params.
  if (url.includes('res.cloudinary.com')) return cloudinaryResize(url, width);

  return url; // local assets, legacy Airtable, blob/data previews — untouched
}
