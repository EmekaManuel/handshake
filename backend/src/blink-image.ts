import { Resvg } from '@resvg/resvg-js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { INTER_BOLD, INTER_REGULAR } from './blink-fonts.js'

export type BlinkTone = 'brand' | 'caution' | 'neutral'

export interface PreviewCard {
  /** "100 USDT", or "Trade finished" */
  amount: string
  /** "locked for you" */
  caption: string
  /** "≈ ₦135,000 at the agreed rate" */
  naira: string | null
  /** "Today ₦1,354 per USDT" */
  today?: string | null
  /** The status bar, as on the home-screen widget: "Locked · safe until you meet" */
  statusTitle: string
  /** "Until 13:42 UTC, 6 Dec" */
  statusSub?: string | null
  /** Shown on the right of the status bar while the trade is open. */
  action?: string | null
  tone: BlinkTone
}

// The home-screen widget's light theme.
const C = {
  bg: '#efeeea',
  surface: '#ffffff',
  sunken: '#efeeea',
  line: '#e4e2dc',
  ink: '#141412',
  muted: '#5e5b54',
  brand: '#0b6e4f',
  onBrand: '#ffffff',
  tone: {
    brand: { bg: '#e3f1ea', fg: '#0a5a41' },
    caution: { bg: '#fbf1dc', fg: '#7a4a00' },
    neutral: { bg: '#efeeea', fg: '#141412' },
  },
} as const

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Rough Inter width, enough to size pills and shrink long lines. */
const width = (text: string, size: number, bold = false) => text.length * size * (bold ? 0.6 : 0.54)
const fit = (text: string, size: number, max: number, bold = false) =>
  Math.max(18, Math.min(size, Math.floor((size * max) / Math.max(1, width(text, size, bold)))))

/** The 1200 x 630 preview as SVG, laid out like the home-screen widget. Every state is a word plus an icon. */
export function previewSvg(card: PreviewCard): string {
  const tone = C.tone[card.tone]
  const amountSize = fit(card.amount, 116, 1000, true)
  const glyph =
    card.tone === 'brand'
      ? `<path d="M-11 1 L-3 9 L12 -8" stroke="${tone.bg}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : card.tone === 'caution'
        ? `<rect x="-3" y="-13" width="6" height="16" rx="3" fill="${tone.bg}"/><circle cx="0" cy="11" r="3.6" fill="${tone.bg}"/>`
        : `<rect x="-11" y="-3" width="22" height="6" rx="3" fill="${tone.bg}"/>`
  const pillW = card.today ? width(card.today, 26, true) + 36 : 0
  const todayPill = card.today
    ? `<g transform="translate(${1104 - pillW} 78)">
<rect width="${pillW}" height="46" rx="23" fill="${C.sunken}"/>
<text x="${pillW / 2}" y="32" font-size="26" font-weight="700" fill="${C.ink}" text-anchor="middle">${esc(card.today)}</text></g>`
    : ''
  const barTextMax = card.action ? 700 : 860
  const titleSize = fit(card.statusTitle, 36, barTextMax, true)
  const subSize = card.statusSub ? fit(card.statusSub, 28, barTextMax) : 28
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Inter">
<rect width="1200" height="630" fill="${C.bg}"/>
<rect x="40" y="36" width="1120" height="558" rx="48" fill="${C.surface}" stroke="${C.line}" stroke-width="2"/>
<rect x="96" y="84" width="40" height="40" rx="12" fill="${C.brand}"/>
<path d="M106 105 L114 113 L127 97" stroke="${C.onBrand}" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<text x="150" y="114" font-size="30" font-weight="700" fill="${C.ink}">Handshake</text>
<text x="96" y="${card.naira ? 262 : 300}" font-size="${amountSize}" font-weight="800" fill="${C.ink}">${esc(card.amount)}</text>
<text x="96" y="${card.naira ? 318 : 368}" font-size="${fit(card.caption, 34, 1000)}" fill="${C.muted}">${esc(card.caption)}</text>
${card.naira ? `<text x="96" y="382" font-size="40" font-weight="700" fill="${C.ink}">${esc(card.naira)}</text>` : ''}
${todayPill}
<g transform="translate(96 420)">
<rect width="1008" height="${card.statusSub ? 96 : 80}" rx="26" fill="${tone.bg}"/>
<g transform="translate(${28 + 24} ${card.statusSub ? 48 : 40})"><circle r="24" fill="${tone.fg}"/>${glyph}</g>
<text x="96" y="${card.statusSub ? 42 : 52}" font-size="${titleSize}" font-weight="700" fill="${tone.fg}">${esc(card.statusTitle)}</text>
${card.statusSub ? `<text x="96" y="78" font-size="${subSize}" fill="${tone.fg}">${esc(card.statusSub)}</text>` : ''}
${card.action ? `<text x="980" y="${card.statusSub ? 59 : 52}" font-size="32" font-weight="700" fill="${tone.fg}" text-anchor="end">${esc(card.action)}</text>` : ''}
</g>
<text x="96" y="562" font-size="22" fill="${C.muted}">Data provided by CoinGecko</text>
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
