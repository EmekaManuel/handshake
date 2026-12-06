import { Resvg } from '@resvg/resvg-js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { INTER_BOLD, INTER_REGULAR } from './blink-fonts.js'

export type BlinkTone = 'brand' | 'caution' | 'neutral'

export interface PreviewCard {
  /** "100 USDT" */
  amount: string
  /** "locked for you" */
  caption: string
  /** "≈ ₦135,000 at the agreed rate" */
  naira: string | null
  statusWord: string
  tone: BlinkTone
}

// Design-system colours (light theme).
const C = {
  bg: '#f7f6f3',
  surface: '#ffffff',
  line: '#e4e2dc',
  ink: '#141412',
  muted: '#5e5b54',
  brand: '#0b6e4f',
  onBrand: '#ffffff',
  tone: {
    brand: { bg: '#e3f1ea', ink: '#0a5a41' },
    caution: { bg: '#fbf1dc', ink: '#7a4a00' },
    neutral: { bg: '#efeeea', ink: '#5e5b54' },
  },
} as const

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The 1200 x 630 preview as SVG. Every state is a word plus an icon, never colour alone. */
export function previewSvg(card: PreviewCard): string {
  const tone = C.tone[card.tone]
  const amountSize = card.amount.length > 14 ? 76 : card.amount.length > 10 ? 96 : 120
  const pillWidth = 70 + card.statusWord.length * 24
  const icon =
    card.tone === 'brand'
      ? `<path d="M-8 1 L-2 7 L9 -6" stroke="${tone.bg}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : card.tone === 'caution'
        ? `<rect x="-2" y="-9" width="4" height="12" rx="2" fill="${tone.bg}"/><circle cx="0" cy="8" r="2.6" fill="${tone.bg}"/>`
        : `<rect x="-8" y="-2" width="16" height="4" rx="2" fill="${tone.bg}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Inter">
<rect width="1200" height="630" fill="${C.bg}"/>
<rect x="48" y="48" width="1104" height="534" rx="32" fill="${C.surface}" stroke="${C.line}" stroke-width="2"/>
<rect x="96" y="92" width="44" height="44" rx="14" fill="${C.brand}"/>
<path d="M107 115 L116 124 L131 104" stroke="${C.onBrand}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<text x="154" y="124" font-size="34" font-weight="700" fill="${C.ink}">Handshake</text>
<text x="96" y="${card.naira ? 290 : 310}" font-size="${amountSize}" font-weight="700" fill="${C.ink}">${esc(card.amount)}</text>
<text x="96" y="${card.naira ? 350 : 372}" font-size="44" fill="${C.muted}">${esc(card.caption)}</text>
${card.naira ? `<text x="96" y="420" font-size="44" font-weight="700" fill="${C.ink}">${esc(card.naira)}</text>` : ''}
<g transform="translate(96 470)">
<rect width="${pillWidth}" height="64" rx="32" fill="${tone.ink}"/>
<g transform="translate(40 32)">${icon}</g>
<text x="72" y="43" font-size="32" font-weight="700" fill="${tone.bg}">${esc(card.statusWord)}</text>
</g>
<text x="1104" y="548" font-size="26" fill="${C.muted}" text-anchor="end">Data provided by CoinGecko</text>
</svg>`
}

let fontFiles: string[] | null = null
/** The renderer reads fonts from files, so the embedded ones are written once to the temp folder. */
function fonts(): string[] {
  if (fontFiles) return fontFiles
  const dir = join(tmpdir(), 'handshake-fonts')
  mkdirSync(dir, { recursive: true })
  fontFiles = [
    [join(dir, 'Inter-Regular.ttf'), INTER_REGULAR],
    [join(dir, 'Inter-Bold.ttf'), INTER_BOLD],
  ].map(([file, data]) => {
    writeFileSync(file as string, data as Buffer)
    return file as string
  })
  return fontFiles
}

export function previewPng(card: PreviewCard): Buffer {
  const resvg = new Resvg(previewSvg(card), {
    font: { fontFiles: fonts(), loadSystemFonts: false, defaultFontFamily: 'Inter' },
  })
  return resvg.render().asPng()
}
