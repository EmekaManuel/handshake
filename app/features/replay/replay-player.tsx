import { useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { useEffect, useState } from 'react'
import { Attribution } from '@/components/ds/attribution'
import { Button } from '@/components/ds/button'
import { Card, Loading, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { useActiveAlarm } from '@/features/alarm/alarm-store'
import { ringAlarm } from '@/features/alarm/ring'
import { AlarmEvent, mergeAlarms } from '@/features/watchdog/alarm-history'
import { WatchdogSignals } from '@/features/watchdog/watchdog-panel'
import { ReplayResult, apiGet } from '@/utils/api'
import { alarmMessage } from '@/utils/market-copy'
import { timeOfDay } from '@/utils/format'
import { useAppActive } from '@/utils/use-app-active'

const STEP_MS = 2000

export function ReplayPlayer() {
  const replay = useQuery({
    queryKey: ['replay', 'latest'],
    queryFn: ({ signal }) => apiGet<ReplayResult>('/api/replay/latest', signal),
    staleTime: Infinity,
    retry: false,
  })

  return (
    <Card>
      <T accessibilityRole="header" v="headline">
        Replay of a real rug
      </T>
      {replay.data ? (
        <Timeline initial={replay.data} key={replay.data.replay.id} />
      ) : replay.error ? (
        <Problem
          error={replay.error}
          message="Couldn’t load the replay. Check your connection and retry."
          onRetry={() => void replay.refetch()}
        />
      ) : (
        <Loading label="Loading the replay…" />
      )}
      <Attribution />
    </Card>
  )
}

function Timeline({ initial }: { initial: ReplayResult }) {
  const [reading, setReading] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [history, setHistory] = useState<AlarmEvent[]>([])
  const focused = useIsFocused()
  const appActive = useAppActive()
  const alarm = useActiveAlarm()
  const { id, symbol, step, steps } = reading.replay
  const finished = step >= steps - 1

  useEffect(() => {
    if (!playing || !focused || !appActive || alarm || finished || error) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const next = await apiGet<ReplayResult>(`/api/replay/${id}?t=${step + 1}`, controller.signal)
        if (controller.signal.aborted) return
        const merged = mergeAlarms(history, next, next.timestamp)
        setHistory(merged.history)
        setReading(next)
        if (merged.raised.length) ringAlarm(`replay-${id}`, merged.raised, symbol)
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e : new Error(String(e)))
      }
    }, STEP_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [alarm, appActive, error, finished, focused, history, id, playing, step, symbol])

  function toggle() {
    if (finished) {
      setReading(initial)
      setHistory([])
    }
    setPlaying(finished || !playing)
  }

  return (
    <>
      <T v="label">{symbol} on Solana</T>
      <T color="ink-muted" v="body-sm">
        Reading {step + 1} of {steps} · {timeOfDay(reading.timestamp)}
      </T>
      <WatchdogSignals result={reading} />
      {reading.replay.method === 'historical' ? (
        <T color="ink-muted" v="caption">
          The replay uses past balances and CoinGecko prices.
        </T>
      ) : null}
      {[...history].reverse().map((event) => (
        <T color={event.clearedAt ? 'ink-muted' : 'alarm-ink'} key={`${event.type}-${event.raisedAt}`} v="body-sm">
          {alarmMessage(event.type, event.message)}
        </T>
      ))}
      {error ? (
        <Problem
          error={error}
          message="Couldn’t load the next step. Check your connection and retry."
          onRetry={() => setError(null)}
        />
      ) : (
        <Button
          onPress={toggle}
          size="md"
          title={finished ? 'Replay again' : playing ? 'Pause replay' : step ? 'Resume replay' : 'Play replay'}
          variant="secondary"
        />
      )}
    </>
  )
}
