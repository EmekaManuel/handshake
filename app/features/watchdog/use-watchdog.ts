import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { TradeRecord, loadTradeRecord, saveTradeRecord } from '@/features/escrow/trade-records'
import type { TradeMemo } from '@/features/escrow/memo'
import { RiskResult, WatchResult, apiGet, apiPost } from '@/utils/api'
import { useAppActive } from '@/utils/use-app-active'
import { mergeAlarms } from './alarm-history'
import { loadAlarmHistory, saveAlarmHistory } from './alarm-storage'

export const WATCH_EVERY_MS = 30_000

/**
 * The baseline to compare against. The seller's phone saved one at lock. Any other phone takes its own
 * the first time it opens the locked trade, and keeps it.
 */
function useBaseline(trade: string, terms: TradeMemo | undefined, locked: boolean) {
  return useQuery({
    queryKey: ['baseline', trade],
    queryFn: async (): Promise<TradeRecord> => {
      const saved = await loadTradeRecord(trade)
      if (saved && saved.ref === terms!.ref) return saved
      const risk = await apiGet<RiskResult>(`/api/risk?ref=${terms!.ref}`)
      const record: TradeRecord = {
        trade,
        ref: terms!.ref,
        agreedNgnPerToken: terms!.ngnPerToken,
        baseline: risk.baseline,
        origin: 'first-view',
        savedAt: new Date().toISOString(),
      }
      await saveTradeRecord(record)
      return record
    },
    enabled: !!terms && locked,
    staleTime: Infinity,
    retry: 2,
  })
}

export function useAlarmHistory(trade: string) {
  return useQuery({ queryKey: ['alarms', trade], queryFn: () => loadAlarmHistory(trade), staleTime: Infinity })
}

/** Polls /api/watch every 30 s, only while this screen is in front and the trade is locked. */
export function useWatchdog(trade: string, terms: TradeMemo | undefined, locked: boolean) {
  const client = useQueryClient()
  const focused = useIsFocused()
  const appActive = useAppActive()
  const baseline = useBaseline(trade, terms, locked)
  const watching = locked && focused && appActive && !!terms && !!baseline.data

  const check = useQuery({
    queryKey: ['watch', trade],
    queryFn: async () => {
      const result = await apiPost<WatchResult>('/api/watch', {
        ref: terms!.ref,
        baseline: baseline.data!.baseline,
        agreedNgnPerToken: terms!.ngnPerToken,
      })
      const { history } = mergeAlarms(await loadAlarmHistory(trade), result, result.timestamp)
      await saveAlarmHistory(trade, history)
      client.setQueryData(['alarms', trade], history)
      return result
    },
    enabled: watching,
    refetchInterval: WATCH_EVERY_MS,
    retry: 1,
  })
  return { baseline, check, watching }
}
