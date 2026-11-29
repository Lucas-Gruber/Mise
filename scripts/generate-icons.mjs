#!/usr/bin/env node
/**
 * Generates all Mise app icons (PWA, maskable, Apple touch, favicons) from a
 * single source glyph. Run with `pnpm icons` after changing the brand mark.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pub = join(root, 'public')
const branding = join(root, 'branding')

const SAGE = '#4F6F52'
const LINEN = '#F8F7F2'
const TERRACOTTA = '#D49A7B'

/** The "m." glyph on a 512×512 canvas. `scale` shrinks it around the centre (maskable safe zone). */
function glyph(scale = 1, ink = LINEN) {
  const t =
    scale === 1 ? '' : ` transform="translate(256 256) scale(${scale}) translate(-256 -256)"`
  return `<g${t}>
    <g fill="none" stroke="${ink}" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">
      <path d="M118 352V236c0-34 24-58 56-58s56 24 56 58v116"/>
      <path d="M230 236c0-34 24-58 56-58s56 24 56 58v116"/>
    </g>
    <circle cx="404" cy="348" r="24" fill="${TERRACOTTA}"/>
  </g>`
}

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>\n`

/** Rounded app mark – used for favicons and "any" purpose manifest icons. */
const rounded = svg(`<rect width="512" height="512" rx="112" fill="${SAGE}"/>${glyph()}`)
/** Full-bleed square – iOS applies its own corner mask. */
const square = svg(`<rect width="512" height="512" fill="${SAGE}"/>${glyph(0.9)}`)
/** Maskable – glyph kept inside the 80 % safe zone. */
const maskable = svg(`<rect width="512" height="512" fill="${SAGE}"/>${glyph(0.72)}`)
/** Monochrome glyph for Safari pinned tabs / future use. */
const mono = svg(glyph(1, '#000000').replace(TERRACOTTA, '#000000'))

const png = (source, size, file) =>
  sharp(Buffer.from(source), { density: Math.max(72, (size / 512) * 72 * 4) })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(join(pub, file))

await mkdir(join(pub, 'icons'), { recursive: true })
await mkdir(branding, { recursive: true })

await Promise.all([
  writeFile(join(branding, 'mise-mark.svg'), rounded),
  writeFile(join(branding, 'mise-mark-square.svg'), square),
  writeFile(join(branding, 'mise-mark-maskable.svg'), maskable),
  writeFile(join(branding, 'mise-glyph-mono.svg'), mono),
  writeFile(join(pub, 'favicon.svg'), rounded),
  png(rounded, 16, 'favicon-16x16.png'),
  png(rounded, 32, 'favicon-32x32.png'),
  png(rounded, 48, 'favicon-48x48.png'),
  png(square, 180, 'apple-touch-icon.png'),
  png(square, 167, 'icons/apple-touch-icon-167.png'),
  png(square, 152, 'icons/apple-touch-icon-152.png'),
  png(square, 120, 'icons/apple-touch-icon-120.png'),
  png(rounded, 64, 'icons/pwa-64x64.png'),
  png(rounded, 192, 'icons/pwa-192x192.png'),
  png(rounded, 512, 'icons/pwa-512x512.png'),
  png(maskable, 192, 'icons/maskable-192x192.png'),
  png(maskable, 512, 'icons/maskable-512x512.png'),
])

// favicon.ico containing a 32×32 PNG (PNG-in-ICO is supported by all current browsers).
const ico32 = await sharp(Buffer.from(rounded), { density: 288 }).resize(32, 32).png().toBuffer()
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
const entry = Buffer.alloc(16)
entry.writeUInt8(32, 0)
entry.writeUInt8(32, 1)
entry.writeUInt8(0, 2)
entry.writeUInt8(0, 3)
entry.writeUInt16LE(1, 4)
entry.writeUInt16LE(32, 6)
entry.writeUInt32LE(ico32.length, 8)
entry.writeUInt32LE(22, 12)
await writeFile(join(pub, 'favicon.ico'), Buffer.concat([header, entry, ico32]))

console.log('Mise icons generated.')
