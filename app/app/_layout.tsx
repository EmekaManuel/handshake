import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="new-trade" options={{ title: 'New trade' }} />
        <Stack.Screen name="trade/[pda]" options={{ title: 'Trade room' }} />
      </Stack>
      <StatusBar style="auto" />
    </AppProviders>
  )
}
