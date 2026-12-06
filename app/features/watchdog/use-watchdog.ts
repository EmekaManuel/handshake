import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { ringAlarm } from '@/features/alarm/ring'
import { TradeRecord, loadTradeRecord, saveTradeRecord } from '@/features/escrow/trade-records'
import type { TradeTerms } from '@/features/escrow/use-trades'
import { AlarmType, RiskResult, WatchResult, apiGet, apiPost } from '@/utils/api'
import { useAppActive } from '@/utils/use-app-active'
import { mergeAlarms } from './alarm-history'
import { loadAlarmHistory, saveAlarmHistory } from './alarm-storage'
import { testAlarms } from './test-alarms'

export const WATCH_EVERY_MS = 30_000

/**
 * The baseline to compare against. The seller's phone saved one at lock. Any other phone takes its own
 * the first time it opens the locked trade, and keeps it.
 */
export function useBaseline(trade: string, terms: TradeTerms | undefined, locked: boolean) {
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
        lockedNgnPerToken: terms!.lockedNgnPerToken,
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
export function useWatchdog(trade: string, terms: TradeTerms | undefined, locked: boolean) {
  const client = useQueryClient()
  const focused = useIsFocused()
  const appActive = useAppActive()
  const baseline = useBaseline(trade, terms, locked)
  const watching = locked && focused && appActive && !!terms && !!baseline.data

  const check = useQuery({
    // A newly agreed rate is a new comparison point, so it starts a new check straight away.
    queryKey: ['watch', trade, terms?.ngnPerToken],
    queryFn: async () => {
      const result = testAlarms.apply(
        trade,
        await apiPost<WatchResult>('/api/watch', {
          ref: terms!.ref,
          baseline: baseline.data!.baseline,
          agreedNgnPerToken: terms!.ngnPerToken,
        }),
      )
      const { history, raised } = mergeAlarms(await loadAlarmHistory(trade), result, result.timestamp)
      await saveAlarmHistory(trade, history)
      client.setQueryData(['alarms', trade], history)
      if (raised.length) ringAlarm(trade, raised)
      return result
    },
    enabled: watching,
    placeholderData: keepPreviousData,
    refetchInterval: WATCH_EVERY_MS,
    retry: 1,
  })

  /** Developer test: rings again even if this alarm was already on. */
  async function forceAlarm(type: AlarmType) {
    const at = new Date().toISOString()
    const history = (await loadAlarmHistory(trade)).map((e) =>
      e.type === type && !e.clearedAt ? { ...e, clearedAt: at } : e,
    )
    await saveAlarmHistory(trade, history)
    testAlarms.force(trade, type)
    await check.refetch()
  }

  async function clearForced() {
    testAlarms.clear(trade)
    await check.refetch()
  }

  return { baseline, check, watching, forceAlarm, clearForced }
}
