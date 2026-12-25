const POSITION_SEGMENT = /\/c_crop,w_(\d+),h_(\d+),x_\d+,y_\d+(?=\/v\d+\/)/;

// Shape of the ProductCard image area. The backoffice positions photos in the
// same frame (THUMBNAIL_RATIO in its src/lib/item-image.ts) — keep the two in step.
const CARD_IMAGE_RATIO = 255 / 340;

/**
 * Photo for product cards. The backoffice can save a repositioned view of an
 * item's first photo in `mainImageUrl`; use it only when it belongs to the
 * current first photo and was made for this card shape, otherwise show that
 * photo as is. Product page galleries keep using `imageUrls`.
 */
export function getItemThumbnail(item: {
  imageUrls?: string[];
  mainImageUrl?: string;
}): string | undefined {
  const first = item.imageUrls?.[0];
  const positioned = item.mainImageUrl;
  // A migrated cover (baked to the card shape at migration time, served from R2 /
  // any non-Cloudinary host) is already the right crop — trust it as-is. The
  // crop-ratio check below only applies to legacy Cloudinary c_crop URLs.
  if (positioned && !positioned.includes('res.cloudinary.com')) return positioned;
  const match = positioned?.match(POSITION_SEGMENT);
  if (!positioned || !match || positioned.replace(POSITION_SEGMENT, '') !== first) return first;
  const ratio = Number(match[1]) / Number(match[2]);
  return Math.abs(ratio / CARD_IMAGE_RATIO - 1) <= 0.02 ? positioned : first;
}
