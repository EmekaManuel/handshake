// Draws the app's icon, splash mark and notification icon, and synthesises the alarm sound, so every
// asset can be rebuilt from this file. No dependencies: `node scripts/make-app-assets.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'assets')
const images = join(assets, 'images')
const sounds = join(assets, 'sounds')
mkdirSync(images, { recursive: true })
mkdirSync(sounds, { recursive: true })

// The mark, in its 24-unit viewBox (design/components/Logo): a filled square and an open one.
const FILLED = { x: 1.5, y: 7, w: 13, h: 13, r: 4 }
const OPEN = { x: 9.25, y: 3.75, w: 12, h: 12, r: 3.5, stroke: 2.25 }

/** Signed distance from a point to a rounded rectangle; negative inside. */
function roundedRect(px, py, { x, y, w, h, r }) {
  const dx = Math.abs(px - (x + w / 2)) - (w / 2 - r)
  const dy = Math.abs(py - (y + h / 2)) - (h / 2 - r)
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** A square PNG of the mark. `scale` is how much of the canvas the 24-unit viewBox takes. */
function markPng(size, { color, background, scale = 1 }) {
  const unit = (size * scale) / 24
  const offset = (size - size * scale) / 2
  const fg = rgb(color)
  const bg = background ? rgb(background) : null
  const rows = Buffer.alloc((size * 4 + 1) * size) // each row starts with its filter byte, 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5 - offset) / unit
      const py = (y + 0.5 - offset) / unit
      const coverage = (d) => Math.min(1, Math.max(0, 0.5 - d * unit))
      const a = Math.max(coverage(roundedRect(px, py, FILLED)), coverage(Math.abs(roundedRect(px, py, OPEN)) - OPEN.stroke / 2))
      const at = y * (size * 4 + 1) + 1 + x * 4
      for (let c = 0; c < 3; c++) rows[at + c] = bg ? Math.round(bg[c] + (fg[c] - bg[c]) * a) : fg[c]
      rows[at + 3] = bg ? 255 : Math.round(a * 255)
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 6, 0, 0, 0], 8) // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const BRAND = '#0b6e4f'
const ON_BRAND = '#ffffff'
const ON_BRAND_DARK = '#04140d'

const png = (name, size, options) => writeFileSync(join(images, name), markPng(size, options))
png('icon.png', 1024, { color: ON_BRAND, background: BRAND, scale: 0.72 })
png('splash-icon.png', 1024, { color: ON_BRAND })
png('splash-icon-dark.png', 1024, { color: ON_BRAND_DARK })
// Adaptive icons are cropped to roughly the middle two thirds, so the mark sits well inside that.
png('android-icon-foreground.png', 1024, { color: ON_BRAND, scale: 0.52 })
png('android-icon-monochrome.png', 1024, { color: ON_BRAND, scale: 0.52 })
png('notification-icon.png', 96, { color: ON_BRAND })

/**
 * Three urgent two-tone beeps and a short rest, in the rhythm of a smoke alarm. Loops cleanly: the file
 * starts and ends in silence-level samples.
 */
function alarmWav() {
  const rate = 22_050
  const beeps = [0, 0.4, 0.8]
  const length = 0.28
  const total = 1.7
  const samples = Buffer.alloc(Math.round(rate * total) * 2)
  for (let i = 0; i < samples.length / 2; i++) {
    const t = i / rate
    const start = beeps.find((b) => t >= b && t < b + length)
    let v = 0
    if (start !== undefined) {
      const into = t - start
      const f = into < length / 2 ? 988 : 1319
      const envelope = Math.min(1, into / 0.008, (length - into) / 0.02)
      v = envelope * (0.62 * Math.sin(2 * Math.PI * f * t) + 0.22 * Math.sin(6 * Math.PI * f * t))
    }
    samples.writeInt16LE(Math.round(v * 32_000), i * 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + samples.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(samples.length, 40)
  return Buffer.concat([header, samples])
}

// The name becomes an Android raw resource, so it is lowercase with underscores.
writeFileSync(join(sounds, 'handshake_alarm.wav'), alarmWav())
console.log('wrote app icons, splash marks, notification icon and handshake_alarm.wav')
