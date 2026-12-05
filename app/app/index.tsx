import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import React from 'react'
import { appStyles } from '@/constants/app-styles'

export default function HomeScreen() {
  return (
    <SafeAreaView style={appStyles.screen}>
      <ScrollView contentContainerStyle={appStyles.stack}>
        <Text style={appStyles.title}>Handshake</Text>
        <Text>Face-to-face crypto trades with a smoke alarm on the deal. Devnet.</Text>
        <AccountFeatureIndex />
      </ScrollView>
    </SafeAreaView>
  )
}
