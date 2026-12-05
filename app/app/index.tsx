import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PrimaryButton } from '@/components/ui'
import { appStyles } from '@/constants/app-styles'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { TradeList } from '@/features/trade/trade-list'
import { WalletCard } from '@/features/wallet/wallet-card'

export default function HomeScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  return (
    <SafeAreaView style={appStyles.screen}>
      <ScrollView contentContainerStyle={[appStyles.stack, { paddingBottom: 24 }]}>
        <Text style={appStyles.title}>Handshake</Text>
        <Text>Face-to-face crypto trades with a smoke alarm on the deal. Devnet.</Text>
        {account ? (
          <WalletCard address={account.address} />
        ) : (
          <Text>Connect a wallet below to get test funds and see your trades.</Text>
        )}
        <PrimaryButton onPress={() => router.push('/new-trade')} title="New trade" />
        {account ? <TradeList owner={account.address} /> : null}
        <AccountFeatureIndex />
      </ScrollView>
    </SafeAreaView>
  )
}
