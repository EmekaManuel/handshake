'use no memo'
// app/widgets/HandshakeWidget.tsx
// Handshake home-screen widget, styled to the Handshake design system.
// Library: react-native-android-widget. One component renders both sizes;
// it switches to the compact layout when the widget is narrower than 250 dp.
import { FlexWidget, TextWidget, SvgWidget } from 'react-native-android-widget';

export type TradeStatus = 'none' | 'watching' | 'alarm';

export interface WidgetData {
  rate: number;          // USDT/NGN now
  low7d: number;         // 7-day low
  high7d: number;        // 7-day high
  change24h: number;     // percent, e.g. -0.2
  updatedAgo: string;    // "1 min ago", "just now"
  status: TradeStatus;
  alarmText?: string;    // e.g. "price moved 4%" (status === 'alarm')
  checkedAgo?: string;   // e.g. "1 min ago" (status === 'watching')
  tradeUri?: string;     // deep link to the trade room, e.g. handshake://trade/<pda>
  attribution: string;   // from /api/widget, e.g. "Data provided by CoinGecko"
}

// Design-system colours (tokens.json). Never put white text on alarm orange.
const THEMES = {
  light: {
    surface: '#FFFFFF', sunken: '#EFEEEA', line: '#E4E2DC', ink: '#141412', muted: '#5E5B54',
    brand: '#0B6E4F', onBrand: '#FFFFFF', brandSoft: '#E3F1EA', brandInk: '#0A5A41',
    alarm: '#F06A1D', onAlarm: '#1A0A03',
  },
  dark: {
    surface: '#17181A', sunken: '#0A0B0A', line: '#2A2C2E', ink: '#F2F1EE', muted: '#A4A29C',
    brand: '#4BE39A', onBrand: '#04140D', brandSoft: '#10291E', brandInk: '#6EE7A8',
    alarm: '#F2602A', onAlarm: '#1A0A03',
  },
} as const;
type Colors = { [K in keyof (typeof THEMES)['light']]: `#${string}` };


const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');

// 7-day range: a hairline track with a ring marking where today's rate sits.
function rangeSvg(c: Colors, width: number, rate: number, low: number, high: number) {
  const pos = high > low ? Math.min(1, Math.max(0, (rate - low) / (high - low))) : 0.5;
  const r = 6;
  const x = r + pos * (width - 2 * r);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="14" viewBox="0 0 ${width} 14">
  <rect x="0" y="4" width="${width}" height="6" rx="3" fill="${c.line}"/>
  <circle cx="${x}" cy="7" r="6" fill="${c.ink}"/>
  <circle cx="${x}" cy="7" r="3" fill="${c.surface}"/>
</svg>`;
}

// Status icons: every state is a word plus an icon, never colour alone.
function iconSvg(kind: TradeStatus, fg: string, bg: string, size: number) {
  const s = size;
  const glyph =
    kind === 'watching'
      ? `<path d="M${s * 0.28} ${s * 0.52} L${s * 0.44} ${s * 0.67} L${s * 0.73} ${s * 0.36}" stroke="${bg}" stroke-width="${s * 0.11}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : kind === 'alarm'
      ? `<rect x="${s * 0.45}" y="${s * 0.24}" width="${s * 0.1}" height="${s * 0.32}" rx="${s * 0.05}" fill="${bg}"/><circle cx="${s / 2}" cy="${s * 0.72}" r="${s * 0.065}" fill="${bg}"/>`
      : `<path d="M${s / 2} ${s * 0.3} V${s * 0.7} M${s * 0.3} ${s / 2} H${s * 0.7}" stroke="${bg}" stroke-width="${s * 0.1}" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}" fill="${fg}"/>${glyph}</svg>`;
}

const brandMark = (c: Colors) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="5" fill="${c.brand}"/><path d="M4.5 8.3 L7 10.6 L11.5 5.6" stroke="${c.onBrand}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function statusContent(c: Colors, d: WidgetData, compact: boolean) {
  switch (d.status) {
    case 'watching':
      return { bg: c.brandSoft, fg: c.brandInk, title: compact ? 'Watching' : 'Locked · watching',
        sub: `All clear · checked ${d.checkedAgo ?? 'just now'}`, action: 'Open ›' };
    case 'alarm':
      return { bg: c.alarm, fg: c.onAlarm, title: compact ? 'Alarm' : `Alarm · ${d.alarmText ?? 'check your trade'}`,
        sub: 'Open to check the price or walk away', action: 'Open ›' };
    default:
      return { bg: c.sunken, fg: compact ? c.muted : c.ink, title: compact ? 'No trade' : 'No open trade',
        sub: 'Lock crypto before you meet', action: 'New trade ›' };
  }
}

function StatusBar({ c, d, compact }: { c: Colors; d: WidgetData; compact: boolean }) {
  const s = statusContent(c, d, compact);
  const iconSize = compact ? 18 : 22;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: d.status === 'none' ? 'handshake://new-trade' : d.tradeUri ?? 'handshake://home' }}
      style={{
        width: 'match_parent', flexDirection: 'row', alignItems: 'center',
        backgroundColor: s.bg, borderRadius: 14,
        paddingHorizontal: compact ? 8 : 12, paddingVertical: compact ? 7 : 9, flexGap: compact ? 6 : 10,
      }}
    >
      <SvgWidget svg={iconSvg(d.status, s.fg, s.bg, iconSize)} style={{ width: iconSize, height: iconSize }} />
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <TextWidget text={s.title} maxLines={1} truncate="END"
          style={{ fontSize: compact ? 12 : 14, fontWeight: '700', color: s.fg }} />
        {!compact && (
          <TextWidget text={s.sub} maxLines={1} truncate="END"
            style={{ fontSize: 12, color: s.fg }} />
        )}
      </FlexWidget>
      {!compact && (
        <TextWidget text={s.action} style={{ fontSize: 13, fontWeight: '700', color: s.fg }} />
      )}
    </FlexWidget>
  );
}

export function HandshakeWidget({
  data: d, width, theme = 'light',
}: { data: WidgetData; width: number; theme?: 'light' | 'dark' }) {
  const c = THEMES[theme];
  const compact = width < 250;
  // Spacer above is flexible; the root keeps a small bottom padding so the bar never touches the edge.
  const pad = compact ? 12 : 16;
  const arrow = d.change24h >= 0 ? '▲' : '▼';
  const change = `${arrow} ${Math.abs(d.change24h).toFixed(1)}% today`;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent', width: 'match_parent', flexDirection: 'column',
        backgroundColor: c.surface, borderRadius: 24,
        paddingHorizontal: pad, paddingTop: compact ? 12 : 14, paddingBottom: 12,
      }}
    >
      {/* Header: brand mark + label (+ app name on the wide layout) */}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
        <SvgWidget svg={brandMark(c)} style={{ width: 16, height: 16 }} />
        <TextWidget text="USDT in naira" style={{ fontSize: 12, fontWeight: '600', color: c.muted }} />
        {!compact && <FlexWidget style={{ flex: 1 }} />}
        {!compact && <TextWidget text="Handshake" style={{ fontSize: 12, color: c.muted }} />}
      </FlexWidget>

      {/* Rate + today's change */}
      {compact ? (
        <FlexWidget style={{ flexDirection: 'column', marginTop: 4 }}>
          <TextWidget text={naira(d.rate)} style={{ fontSize: 26, fontWeight: '800', color: c.ink }} />
          <TextWidget text={change} style={{ fontSize: 11, color: c.muted }} />
        </FlexWidget>
      ) : (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <TextWidget text={naira(d.rate)} style={{ fontSize: 34, fontWeight: '800', color: c.ink }} />
          <FlexWidget style={{ flex: 1 }} />
          <FlexWidget style={{ backgroundColor: c.sunken, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 }}>
            <TextWidget text={change} style={{ fontSize: 12, fontWeight: '700', color: c.ink }} />
          </FlexWidget>
        </FlexWidget>
      )}

      {/* 7-day range */}
      <SvgWidget
        svg={rangeSvg(c, width - pad * 2, d.rate, d.low7d, d.high7d)}
        style={{ width: width - pad * 2, height: 14, marginTop: 6 }}
      />
      {!compact && (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', marginTop: 2 }}>
          <TextWidget text={`7-day low ${naira(d.low7d)}`} style={{ fontSize: 11, color: c.muted }} />
          <FlexWidget style={{ flex: 1 }} />
          <TextWidget text={`high ${naira(d.high7d)}`} style={{ fontSize: 11, color: c.muted }} />
        </FlexWidget>
      )}

      {/* Push the status bar to the bottom however tall the widget is */}
      <FlexWidget style={{ flex: 1 }} />
      <StatusBar c={c} d={d} compact={compact} />

      {/* CoinGecko attribution, required on every surface showing its data */}
      <TextWidget
        text={compact ? d.attribution : `${d.attribution} · ${d.updatedAgo}`}
        maxLines={1} truncate="END"
        style={{ fontSize: compact ? 10 : 11, color: c.muted, marginTop: 6 }}
      />
    </FlexWidget>
  );
}
