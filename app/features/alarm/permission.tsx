import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { useEffect } from 'react'
import { Linking, Modal, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/ds/button'
import { Note } from '@/components/ds/card'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { useSplashPlaying } from '@/features/splash/splash-state'
import { radius, space, useTheme } from '@/theme'
import { useAppActive } from '@/utils/use-app-active'
import { setupAlarmChannel } from './notifications'

const ASKED = 'handshake:notifications-asked'
const KEY = ['alarm-permission']

export function useAlarmPermission() {
  const client = useQueryClient()
  const appActive = useAppActive()
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => ({
      ...(await Notifications.getPermissionsAsync()),
      asked: (await AsyncStorage.getItem(ASKED)) !== null,
    }),
  })
  const { refetch } = query
  // It can be changed in Android's settings while the app is away.
  useEffect(() => {
    if (appActive) void refetch()
  }, [appActive, refetch])

  async function answered(allow: boolean) {
    await AsyncStorage.setItem(ASKED, new Date().toISOString())
    if (allow) {
      // Android 13+ only shows its prompt once a channel exists.
      await setupAlarmChannel()
      await Notifications.requestPermissionsAsync()
    }
    await client.invalidateQueries({ queryKey: KEY })
  }
  return { data: query.data, answered }
}

/** Shown once, on first launch, before Android's own prompt: what the permission is for. */
export function PermissionPrompt() {
  const { c, shadow } = useTheme()
  const insets = useSafeAreaInsets()
  const playing = useSplashPlaying()
  const { data, answered } = useAlarmPermission()
  if (playing || !data || data.asked || data.granted) return null
  return (
    <Modal
      animationType="slide"
      navigationBarTranslucent
      onRequestClose={() => void answered(false)}
      statusBarTranslucent
      transparent
      visible
    >
      <View style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)', flex: 1, justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            boxShadow: shadow.sheet,
            gap: space[3],
            padding: space[6],
            paddingBottom: space[6] + insets.bottom,
          }}
        >
          <Icon color="brand-ink" name="bell" size={30} />
          <T accessibilityRole="header" v="title">
            Let Handshake ring your phone
          </T>
          <T>
            While a trade is open, the watchdog checks the token. If it spots trouble, your phone sounds an alarm and
            shows a notification, so you can stop before cash changes hands.
          </T>
          <View style={{ gap: space[2], marginTop: space[2] }}>
            <Button icon="bell" onPress={() => void answered(true)} title="Allow notifications" />
            <Button onPress={() => void answered(false)} size="md" title="Not now" variant="ghost" />
          </View>
        </View>
      </View>
    </Modal>
  )
}

/** A reminder on Home while notifications are off. */
export function NotificationsOff() {
  const { data, answered } = useAlarmPermission()
  if (!data || data.granted || !data.asked) return null
  return (
    <View style={{ gap: space[2] }}>
      <Note icon="bell" tone="caution">
        Notifications are off. Alarms will only show while Handshake is open.
      </Note>
      <Button
        onPress={() => void (data.canAskAgain ? answered(true) : Linking.openSettings())}
        size="md"
        title="Turn on notifications"
        variant="secondary"
      />
    </View>
  )
}
