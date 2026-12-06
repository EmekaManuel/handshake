import type { AlarmEvent } from '../watchdog/alarm-history'
import type { AlarmType } from '../../utils/api'

const TYPES: readonly AlarmType[] = ['PRICE_MOVE', 'LIQUIDITY_PULLED', 'WHALE_SELLING', 'AUTHORITY_CHANGED']

export function alarmFromPush(data: Record<string, unknown> | undefined) {
  const type = TYPES.find((value) => value === data?.alarmType)
  const { message, timestamp, demo } = data ?? {}
  if (
    !type ||
    typeof message !== 'string' ||
    !message ||
    typeof timestamp !== 'string' ||
    !Number.isFinite(Date.parse(timestamp))
  )
    return null
  const at = new Date(timestamp).toISOString()
  const event: AlarmEvent = { type, message, raisedAt: at, lastSeenAt: at, clearedAt: null }
  return { event, demo: demo === true }
}

/** A pushed alarm describes one signal. It says nothing about the other signals. */
export function recordPushedAlarm(history: AlarmEvent[], event: AlarmEvent) {
  const active = history.find((entry) => entry.type === event.type && !entry.clearedAt)
  if (active) {
    if (active.lastSeenAt >= event.lastSeenAt) return history
    return history.map((entry) =>
      entry === active ? { ...entry, message: event.message, lastSeenAt: event.lastSeenAt } : entry,
    )
  }
  if (history.some((entry) => entry.type === event.type && entry.clearedAt && entry.clearedAt >= event.raisedAt))
    return history
  return [...history, event].slice(-50)
}
