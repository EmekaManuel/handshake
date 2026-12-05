import * as Notifications from 'expo-notifications'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { loadAlarmHistory } from '@/features/watchdog/alarm-storage'
import { MINT_RE } from '@/utils/api'
import { alarmStore } from './alarm-store'
import { tradeOfResponse } from './notifications'

/** Tapping an alarm notification opens its trade room with the alarm sheet over it. */
export function useOpenFromNotification() {
  const router = useRouter()
  useEffect(() => {
    async function open(response: Notifications.NotificationResponse | null) {
      const trade = tradeOfResponse(response)
      if (!trade || !MINT_RE.test(trade)) return
      Notifications.clearLastNotificationResponse()
      router.navigate({ pathname: '/trade/[pda]', params: { pda: trade } })
      const events = (await loadAlarmHistory(trade)).filter((e) => !e.clearedAt)
      if (events.length) alarmStore.open(trade, events)
    }
    // The tap that started the app arrives before this listener exists.
    void open(Notifications.getLastNotificationResponse())
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => void open(response))
    return () => subscription.remove()
  }, [router])
}
