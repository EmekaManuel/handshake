import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium'
import { useFonts } from 'expo-font'
import * as Notifications from 'expo-notifications'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { AlarmModal } from '@/features/alarm/alarm-modal'
import { setupAlarmChannel, tradeOfResponse } from '@/features/alarm/notifications'
import { PermissionPrompt } from '@/features/alarm/permission'
import { useOpenFromNotification } from '@/features/alarm/use-open-from-notification'
import { Intro } from '@/features/splash/intro'
import { useTheme } from '@/theme'

// Held until the fonts are in, then handed to the opening animation.
void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_500Medium,
  })
  const [fromAlarm] = useState(() => tradeOfResponse(Notifications.getLastNotificationResponse()) !== null)
  useEffect(() => {
    void setupAlarmChannel()
  }, [])
  // A font that fails to load falls back to Roboto rather than holding the app on the splash.
  if (!loaded && !error) return null

  return (
    <AppProviders>
      <App fromAlarm={fromAlarm} />
    </AppProviders>
  )
}

function App({ fromAlarm }: { fromAlarm: boolean }) {
  const { c, scheme } = useTheme()
  useOpenFromNotification()
  return (
    <View style={{ backgroundColor: c.bg, flex: 1 }}>
      <Stack screenOptions={{ contentStyle: { backgroundColor: c.bg }, headerShown: false }} />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AlarmModal />
      <PermissionPrompt />
      <Intro skip={fromAlarm} />
    </View>
  )
}
