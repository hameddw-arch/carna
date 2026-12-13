// P1-14: the upload Worker stores WebP copies named <name>-w1200.webp,
// -w600.webp and -w300.webp, and returns the 1200 one. Older uploads (and
// any upload where conversion failed) have no copies and are used as-is.
const VARIANT_RE = /-w1200\.webp$/
export const IMAGE_WIDTHS = [300, 600, 1200] as const
export type ImageWidth = (typeof IMAGE_WIDTHS)[number]

/** URL of the copy at `width`, or the URL unchanged when it has no copies. */
export function getOptimizedImageUrl(url: string, width: ImageWidth = 1200): string {
  if (!url) return ''
  return VARIANT_RE.test(url) ? url.replace(VARIANT_RE, `-w${width}.webp`) : url
}

/** `srcset` for an uploaded image, or undefined when it has no copies. */
export function imageSrcSet(url: string): string | undefined {
  if (!url || !VARIANT_RE.test(url)) return undefined
  return IMAGE_WIDTHS.map(w => `${getOptimizedImageUrl(url, w)} ${w}w`).join(', ')
}
