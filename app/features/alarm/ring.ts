import type { AlarmEvent } from '@/features/watchdog/alarm-history'
import { alarmStore } from './alarm-store'
import { alarmTitle, postAlarmNotification } from './notifications'

/** Everything a new alarm sets off: the full-screen sheet with its sound, and the notification. */
export function ringAlarm(trade: string, events: AlarmEvent[]): void {
  alarmStore.raise(trade, events)
  // If notifications are refused the sheet still rings, so a failure here must not stop the watchdog.
  void postAlarmNotification({
    trade,
    title: alarmTitle(events.map((e) => e.type)),
    body: events.map((e) => e.message).join(' '),
  }).catch((error: unknown) => console.warn('alarm notification failed', error))
}
