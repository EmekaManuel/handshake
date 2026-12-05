import AsyncStorage from '@react-native-async-storage/async-storage'

/** What this phone remembers about a trade it locked: the CoinGecko baseline the watchdog compares against. */
export interface TradeRecord {
  trade: string
  ref: string
  agreedNgnPerToken: number
  /** The `baseline` object from /api/risk, stored as the server sent it. */
  baseline: unknown
  lockSignature: string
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
