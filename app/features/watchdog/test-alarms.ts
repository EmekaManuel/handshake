// Developer switch: makes the watchdog report an alarm the market hasn't raised, so ringing, the sheet and
// both of its actions can be tested on demand. Everything it produces says "Test alarm".
import type { AlarmType, WatchResult } from '@/utils/api'

const messages: Record<AlarmType, string> = {
  PRICE_MOVE: 'Test alarm: price is 4.2% below the agreed rate.',
  LIQUIDITY_PULLED: 'Test alarm: liquidity down 82% in 4 minutes.',
  WHALE_SELLING: 'Test alarm: a top-10 holder’s balance is down 24% in 6 minutes.',
  AUTHORITY_CHANGED: 'Test alarm: the mint authority changed.',
}

const forced = new Map<string, Set<AlarmType>>()

export const testAlarms = {
  force: (trade: string, type: AlarmType) => forced.set(trade, new Set([...(forced.get(trade) ?? []), type])),
  clear: (trade: string) => void forced.delete(trade),
  /** The check as the server sent it, plus whatever has been forced for this trade. */
  apply(trade: string, result: WatchResult): WatchResult {
    const types = forced.get(trade)
    if (!types?.size) return result
    return {
      ...result,
      alarms: [
        ...result.alarms.filter((a) => !types.has(a.type)),
        ...[...types].map((type) => ({ type, message: messages[type] })),
      ],
      missing: result.missing.filter((m) => !types.has(m)),
    }
  },
}
