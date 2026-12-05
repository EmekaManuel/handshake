import AsyncStorage from '@react-native-async-storage/async-storage'

/** What this phone remembers about a trade: the CoinGecko baseline its watchdog compares against. */
export interface TradeRecord {
  trade: string
  ref: string
  /** The rate the watchdog compares against: the lock rate until both sides sign a new one. */
  agreedNgnPerToken: number
  /** The rate at lock, kept once a re-quote has replaced it above. */
  lockedNgnPerToken?: number
  /** The `baseline` object from /api/risk, stored as the server sent it. */
  baseline: unknown
  /**
   * 'first-view' means this phone didn't lock the trade, so its baseline is the token as it was when
   * the trade was first opened here. Records without an origin were saved at lock.
   */
  origin?: 'lock' | 'first-view'
  lockSignature?: string
  savedAt: string
}

const key = (trade: string) => `handshake:trade:${trade}`

export const saveTradeRecord = (record: TradeRecord): Promise<void> =>
  AsyncStorage.setItem(key(record.trade), JSON.stringify(record))

export async function loadTradeRecord(trade: string): Promise<TradeRecord | null> {
  const raw = await AsyncStorage.getItem(key(trade))
  if (!raw) return null
  try {
    return JSON.parse(raw) as TradeRecord
  } catch {
    return null
  }
}
