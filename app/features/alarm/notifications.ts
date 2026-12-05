// The watchdog's notification: a max-importance Android channel with its own sound and vibration.
import * as Notifications from 'expo-notifications'
import type { AlarmType } from '@/utils/api'
import { alarmStore } from './alarm-store'

export const ALARM_CHANNEL = 'handshake-alarm'
const SOUND = 'handshake_alarm.wav'

/** Milliseconds: wait, buzz, wait, buzz, wait, long buzz. */
export const VIBRATION = [0, 600, 250, 600, 250, 900]

Notifications.setNotificationHandler({
  handleNotification: async () => {
    // While the alarm sheet is looping the sound itself, a second copy would only smear it.
    const ringing = !!alarmStore.get()?.ringing
    return { shouldShowBanner: !ringing, shouldShowList: true, shouldPlaySound: !ringing, shouldSetBadge: false }
  },
})

/** A channel keeps the sound it was first created with, so this must be right the first time. */
export async function setupAlarmChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(ALARM_CHANNEL, {
    name: 'Watchdog alarms',
    description: 'Rings when the watchdog spots trouble on one of your open trades.',
    importance: Notifications.AndroidImportance.MAX,
    sound: SOUND,
    enableVibrate: true,
    vibrationPattern: VIBRATION,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
    },
  })
}

const titles: Record<AlarmType, string> = {
  LIQUIDITY_PULLED: 'Liquidity pulled',
  AUTHORITY_CHANGED: 'Token rules changed',
  WHALE_SELLING: 'Big holder selling',
  PRICE_MOVE: 'Price moved',
}

/** Two or three words for what happened, naming the most serious alarm. */
export function alarmTitle(types: AlarmType[]): string {
  const worst = (Object.keys(titles) as AlarmType[]).find((t) => types.includes(t))
  return worst ? titles[worst] : 'Watchdog alarm'
}

const identifier = (trade: string) => `alarm-${trade}`

export async function postAlarmNotification(args: {
  trade: string
  title: string
  body: string
  /** Delay, for hearing the channel with the app in the background. */
  afterSeconds?: number
}): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: identifier(args.trade),
    content: {
      title: args.title,
      body: args.body,
      data: { trade: args.trade },
      sound: SOUND,
      priority: Notifications.AndroidNotificationPriority.MAX,
    },
    trigger: args.afterSeconds
      ? {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: args.afterSeconds,
          channelId: ALARM_CHANNEL,
        }
      : { channelId: ALARM_CHANNEL },
  })
}

export const dismissAlarmNotification = (trade: string) => Notifications.dismissNotificationAsync(identifier(trade))

/** The trade an alarm notification is about, if that is what was tapped. */
export function tradeOfResponse(response: Notifications.NotificationResponse | null): string | null {
  const trade = response?.notification.request.content.data?.trade
  return typeof trade === 'string' ? trade : null
}
