import type { Alarm, AlarmType } from '@/utils/api'

export interface AlarmEvent {
  type: AlarmType
  message: string
  raisedAt: string
  lastSeenAt: string
  clearedAt: string | null
}

const KEEP = 50

/**
 * Folds one watchdog check into a trade's alarm history. An alarm that stays on is one entry; if it
 * clears and comes back, that is a new one. A signal that couldn't be checked clears nothing.
 */
export function mergeAlarms(
  history: AlarmEvent[],
  check: { alarms: Alarm[]; missing: AlarmType[] },
  at: string,
): { history: AlarmEvent[]; raised: AlarmEvent[] } {
  const next = history.map((event) => {
    if (event.clearedAt) return event
    const still = check.alarms.find((a) => a.type === event.type)
    if (still) return { ...event, message: still.message, lastSeenAt: at }
    return check.missing.includes(event.type) ? event : { ...event, clearedAt: at }
  })
  const raised = check.alarms
    .filter((a) => !history.some((e) => e.type === a.type && !e.clearedAt))
    .map((a) => ({ ...a, raisedAt: at, lastSeenAt: at, clearedAt: null }))
  return { history: [...next, ...raised].slice(-KEEP), raised }
}
