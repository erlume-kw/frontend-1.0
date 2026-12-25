// Link-preview crawlers (WhatsApp especially, most aggressively on iOS) time out or refuse
// to fetch og:image when the file is heavy — an unresized upload can easily be 2MB+. This
// caps it to a reasonable preview size (no cropping — only shrinks if the image is bigger).
//
// HOST-AWARE, mirroring optimizeImage(), so it keeps working across the
// Cloudinary → Cloudflare R2 migration:
//   • Cloudflare-hosted (R2, img.erlume.com.kw) → /cdn-cgi/image/ resize.
//   • Cloudinary (legacy / pre-migration) → transform params.
//   • Anything else → untouched.
// Both force a JPEG (no WebP/AVIF, no f_auto) on purpose: some link crawlers
// don't render modern formats in previews.
const CF_IMAGE_HOST = (process.env.NEXT_PUBLIC_IMAGE_HOST ?? '').trim();

export function capPreviewImage(url: string): string {
  if (!url) return url;

  // Cloudflare-hosted (R2): cap to a 1200 box and force JPEG for crawlers.
  if (CF_IMAGE_HOST && url.includes(CF_IMAGE_HOST)) {
    try {
      const u = new URL(url);
      if (u.pathname.startsWith('/cdn-cgi/image/')) return url; // already resized
      u.pathname = `/cdn-cgi/image/fit=scale-down,width=1200,height=1200,format=jpeg${u.pathname}`;
      return u.toString();
    } catch {
      return url;
    }
  }

  // Cloudinary (legacy / during migration): width+height cap, auto quality.
  // No f_auto on purpose so crawlers get a widely-supported format.
  return url.replace('/upload/', '/upload/w_1200,h_1200,c_limit,q_auto/');
}
