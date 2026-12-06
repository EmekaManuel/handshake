'use no memo'

import { FlexWidget, TextWidget } from 'react-native-android-widget'

import type { WidgetData } from './widget-data'

// Tokens from theme.ts. Widgets cannot use hooks, so both themes are rendered and Android picks one.
const palette = {
  light: { bg: '#f7f6f3', ink: '#141412', muted: '#5e5b54', brand: '#0b6e4f', alarm: '#f06a1d', onAlarm: '#1a0a03' },
  dark: { bg: '#0e0f0d', ink: '#f2f1ee', muted: '#a4a29c', brand: '#4be39a', alarm: '#f2602a', onAlarm: '#1a0a03' },
} as const
export type Scheme = keyof typeof palette

const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-US')}`

/** The status always carries a word and a symbol, never colour alone. */
function status(data: WidgetData): { symbol: string; text: string; alarm: boolean } {
  const trade = data.trade
  if (!trade) return { symbol: '–', text: 'No open trade', alarm: false }
  const alarms = trade.verdict?.alarms ?? []
  switch (trade.status) {
    case 'locked':
      return alarms.length
        ? { symbol: '⚠', text: `Alarm: ${alarms[0].message}`, alarm: true }
        : { symbol: '✓', text: 'Locked, watching', alarm: false }
    case 'expired':
      return { symbol: '⏱', text: 'Expired, seller can reclaim', alarm: false }
    case 'closed':
      return { symbol: '✓', text: 'Trade closed', alarm: false }
    default:
      return { symbol: '?', text: 'Status unavailable', alarm: false }
  }
}

function minutesAgo(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

export function HandshakeWidget({ data, scheme, size }: { data: WidgetData | null; scheme: Scheme; size: 'small' | 'medium' }) {
  const c = palette[scheme]
  const root = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c.bg,
    borderRadius: 24,
    padding: 12,
    justifyContent: 'space-between' as const,
  }
  const open = { clickAction: 'OPEN_APP' as const, accessibilityLabel: 'Open Handshake' }

  if (!data) {
    return (
      <FlexWidget {...open} style={root}>
        <TextWidget style={{ color: c.ink, fontSize: 14, fontWeight: 'bold' }} text="Handshake" />
        <TextWidget style={{ color: c.muted, fontSize: 12 }} text="The rate is unavailable. Tap to open." />
      </FlexWidget>
    )
  }

  const s = status(data)
  const range = data.sevenDay
  return (
    <FlexWidget {...open} style={root}>
      <FlexWidget>
        <TextWidget style={{ color: c.muted, fontSize: 11 }} text="USDT in naira" />
        <TextWidget style={{ color: c.ink, fontSize: size === 'small' ? 22 : 28, fontWeight: 'bold' }} text={naira(data.ngnPerUsdt)} />
        {size === 'medium' && range ? (
          <TextWidget
            style={{ color: c.muted, fontSize: 11 }}
            text={`7 days: ${naira(range.low)} to ${naira(range.high)}${data.change24h === null ? '' : `, ${data.change24h >= 0 ? '+' : ''}${data.change24h.toFixed(1)}% today`}`}
          />
        ) : null}
      </FlexWidget>
      <FlexWidget
        style={{
          backgroundColor: s.alarm ? c.alarm : c.bg,
          borderRadius: 12,
          padding: s.alarm ? 6 : 0,
        }}
      >
        <TextWidget
          maxLines={size === 'small' ? 2 : 1}
          style={{ color: s.alarm ? c.onAlarm : c.brand, fontSize: 12, fontWeight: 'bold' }}
          text={`${s.symbol} ${s.text}`}
          truncate="END"
        />
      </FlexWidget>
      <TextWidget
        maxLines={1}
        style={{ color: c.muted, fontSize: 10 }}
        text={`${data.attribution}${size === 'medium' ? `, ${minutesAgo(data.updatedAt)}` : ''}`}
        truncate="END"
      />
    </FlexWidget>
  )
}
