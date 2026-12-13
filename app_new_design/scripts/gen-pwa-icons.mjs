// P1-13: one-off generator for the PWA PNG icons in public/icons/.
// Run manually after the logo changes: `node scripts/gen-pwa-icons.mjs`.
// Uses sharp, which is already installed (via wrangler/miniflare); the
// output PNGs are committed, so the build does not depend on it.
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'

const SRC = 'public/logo.svg'
const OUT = 'public/icons'
mkdirSync(OUT, { recursive: true })

// size: canvas px; inner: share of the canvas the logo may occupy.
// Maskable icons keep the logo inside the 80% safe zone (we use 60%).
const ICONS = [
  { file: 'icon-192.png',          size: 192, inner: 0.78 },
  { file: 'icon-512.png',          size: 512, inner: 0.78 },
  { file: 'icon-512-maskable.png', size: 512, inner: 0.6 },
  { file: 'apple-touch-icon.png',  size: 180, inner: 0.72 },
]

for (const { file, size, inner } of ICONS) {
  const box = Math.round(size * inner)
  const logo = await sharp(SRC, { density: 600 })
    .resize(box, box, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
    .composite([{ input: logo, gravity: 'center' }])
    .flatten({ background: '#ffffff' })
    .png({ compressionLevel: 9 })
    .toFile(`${OUT}/${file}`)
  console.log(`${OUT}/${file}`)
}
