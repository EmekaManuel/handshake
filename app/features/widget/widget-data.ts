import AsyncStorage from '@react-native-async-storage/async-storage'

import { API_URL } from '@/utils/api'
import { widgetAlarmTitle } from '@/utils/market-copy'
import type { WidgetData } from '@/widgets/HandshakeWidget'

/** The trade the widget follows: the one the user last opened while it was locked. */
const TRADE_KEY = 'handshake.widget.trade'
const TIMEOUT_MS = 15_000

export interface WidgetAlarm {
  type: string
  message: string
}

/** What GET /api/widget returns. */
export interface ApiWidgetData {
  ngnPerUsdt: number
  sevenDay: { low: number; high: number; current: number; position: number } | null
  change24h: number | null
  updatedAt: string
  attribution: string
  trade: null | {
    address: string
    status: 'locked' | 'expired' | 'closed' | 'unavailable'
    verdict: null | { checkedAt: string; alarms: WidgetAlarm[]; missing: string[] }
  }
}

export const saveWidgetTrade = (address: string | null) =>
  address ? AsyncStorage.setItem(TRADE_KEY, address) : AsyncStorage.removeItem(TRADE_KEY)

export const loadWidgetTrade = () => AsyncStorage.getItem(TRADE_KEY)

/** Fetches the rate and, when a trade is followed, its status. Resolves to null when the backend cannot be reached. */
export async function fetchWidgetData(): Promise<ApiWidgetData | null> {
  if (!API_URL) return null
  const trade = await loadWidgetTrade()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${API_URL}/api/widget${trade ? `?trade=${encodeURIComponent(trade)}` : ''}`, {
      signal: controller.signal,
    })
    return res.ok ? ((await res.json()) as ApiWidgetData) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

/** Maps the API response to what the widget design draws. */
export function toWidgetData(api: ApiWidgetData): WidgetData {
  const trade = api.trade
  const alarms = trade?.status === 'locked' ? (trade.verdict?.alarms ?? []) : []
  const status: WidgetData['status'] = trade?.status !== 'locked' ? 'none' : alarms.length ? 'alarm' : 'watching'
  const rate = api.ngnPerUsdt
  return {
    rate,
    low7d: api.sevenDay?.low ?? rate,
    high7d: api.sevenDay?.high ?? rate,
    change24h: api.change24h ?? 0,
    updatedAgo: ago(api.updatedAt),
    status,
    alarmText: alarms[0] ? widgetAlarmTitle(alarms[0].type) : undefined,
    checkedAgo: trade?.verdict ? ago(trade.verdict.checkedAt) : undefined,
    tradeUri: trade ? `handshake://trade/${trade.address}` : undefined,
    attribution: api.attribution,
  }
}
