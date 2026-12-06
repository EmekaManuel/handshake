import type { AlarmEvent } from '@/features/watchdog/alarm-history'
import { alarmMessage } from '@/utils/market-copy'
import { alarmStore } from './alarm-store'
import { alarmTitle, postAlarmNotification } from './notifications'

/** Everything a new alarm sets off: the full-screen sheet with its sound, and the notification. */
export function ringAlarm(trade: string, events: AlarmEvent[], replaySymbol?: string): void {
  alarmStore.raise(trade, events, replaySymbol)
  const title = alarmTitle(events.map((e) => e.type))
  // If notifications are refused the sheet still rings, so a failure here must not stop the watchdog.
  void postAlarmNotification({
    trade,
    title: replaySymbol ? `Replay · ${title}` : title,
    body: events.map((e) => alarmMessage(e.type, e.message)).join(' '),
  }).catch((error: unknown) => console.warn('alarm notification failed', error))
}
