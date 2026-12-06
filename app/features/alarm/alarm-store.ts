// The one alarm on screen. A plain store, so the watchdog's query can raise it from outside React.
import { useSyncExternalStore } from 'react'
import type { AlarmEvent } from '@/features/watchdog/alarm-history'

export interface ActiveAlarm {
  trade: string
  events: AlarmEvent[]
  ringing: boolean
  replaySymbol?: string
  demo?: boolean
}

let active: ActiveAlarm | null = null
const listeners = new Set<() => void>()

function set(next: ActiveAlarm | null) {
  active = next
  listeners.forEach((l) => l())
}

const merge = (trade: string, events: AlarmEvent[]) => [
  ...(active?.trade === trade ? active.events.filter((old) => !events.some((e) => e.type === old.type)) : []),
  ...events,
]

export const alarmStore = {
  get: () => active,
  /** A new alarm: show it and ring. */
  raise: (trade: string, events: AlarmEvent[], replaySymbol?: string) =>
    set({ trade, events: merge(trade, events), ringing: true, replaySymbol }),
  /** Look at alarms again, quietly. */
  open: (trade: string, events: AlarmEvent[], demo?: boolean) =>
    set({ trade, events, ringing: active?.trade === trade && active.ringing, demo }),
  silence: () => active && set({ ...active, ringing: false }),
  close: () => set(null),
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useActiveAlarm = () => useSyncExternalStore(subscribe, () => active)
