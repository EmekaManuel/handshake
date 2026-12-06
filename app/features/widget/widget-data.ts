import AsyncStorage from '@react-native-async-storage/async-storage'

import { API_URL } from '@/utils/api'

/** The trade the widget follows: the one the user last opened while it was locked. */
const TRADE_KEY = 'handshake.widget.trade'
const TIMEOUT_MS = 15_000

export interface WidgetAlarm {
  type: string
  message: string
}

/** What GET /api/widget returns. */
export interface WidgetData {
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
export async function fetchWidgetData(): Promise<WidgetData | null> {
  if (!API_URL) return null
  const trade = await loadWidgetTrade()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${API_URL}/api/widget${trade ? `?trade=${encodeURIComponent(trade)}` : ''}`, {
      signal: controller.signal,
    })
    return res.ok ? ((await res.json()) as WidgetData) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
