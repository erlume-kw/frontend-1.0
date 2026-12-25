// Cloudinary delivery optimisation.
//
// We were serving full-size originals straight from Cloudinary, which burned
// through the account's image bandwidth. This helper rewrites a delivery URL on
// the fly so Cloudinary returns a right-sized, modern-format copy instead:
//
//   f_auto   → WebP/AVIF when the browser supports it
//   q_auto   → automatic quality (much smaller, visually lossless)
//   c_limit  → only ever scale DOWN, never up — so small photos keep their
//              native size and nothing is stretched or distorted
//   w_<n>    → cap the width (c_limit keeps the aspect ratio, so height follows)
//
// It only touches Cloudinary image-delivery URLs. Anything else (legacy Airtable
// links, local /images/* assets, blob/data previews) is returned unchanged.
//
// The originals on Cloudinary are never renamed or deleted — this is purely a
// read-time transform baked into the URL.

const UPLOAD_MARKER = '/image/upload/';

// Params we add. Chained after any existing transform, or inserted on its own.
function firstPartyTransform(width: number): string {
  return `f_auto,q_auto,c_limit,w_${width}`;
}

// Does this path segment look like a Cloudinary transformation component
// (e.g. "c_crop,w_1000,h_1333,x_0,y_200") rather than a version ("v123") or a
// public-id folder ("erlume")? Transform components are comma-joined key_value
// pairs; we match on the known param prefixes that start one.
const TRANSFORM_SEG = /(^|,)(c|w|h|x|y|f|q|e|a|dpr|ar|g|b|r|l|co|o|fl|t|z|d)_/;

export function optimizeImage(url: string, width?: number): string;
export function optimizeImage(url: string | undefined | null, width?: number): string | undefined;
export function optimizeImage(url: string | undefined | null, width = 800): string | undefined {
  if (!url || typeof url !== 'string') return url ?? undefined;
  if (!url.includes('res.cloudinary.com')) return url; // not Cloudinary — leave it

  const at = url.indexOf(UPLOAD_MARKER);
  if (at === -1) return url; // not an image-delivery URL (video, fetch, etc.)

  const head = url.slice(0, at + UPLOAD_MARKER.length);
  const rest = url.slice(at + UPLOAD_MARKER.length);
  const firstSeg = rest.split('/')[0] ?? '';

  // Signed / strictly-transformed delivery: the signature is computed over the
  // URL, so injecting a transform would invalidate it. Leave these alone.
  if (firstSeg.startsWith('s--')) return url;

  const transform = firstPartyTransform(width);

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
