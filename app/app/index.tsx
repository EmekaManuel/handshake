import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { Badge } from '@/components/ds/badge'
import { Button } from '@/components/ds/button'
import { Card } from '@/components/ds/card'
import { Screen } from '@/components/ds/screen'
import { T } from '@/components/ds/text'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { NotificationsOff } from '@/features/alarm/permission'
import { TradeList } from '@/features/trade/trade-list'
import { WalletCard } from '@/features/wallet/wallet-card'

export default function HomeScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const newTrade = () => router.push('/new-trade')
  return (
    <Screen
      actions={
        account ? (
          <Button icon="lock" onPress={newTrade} title="New trade" />
        ) : (
          <>
            <AccountFeatureConnect />
            <Button onPress={newTrade} size="md" title="Check a token first" variant="ghost" />
          </>
        )
      }
      right={<Badge dot label="Devnet" tone="brand" />}
    >
      <NotificationsOff />
      <Card>
        <Button onPress={() => router.push('/practice')} size="md" title="Practice trade" variant="secondary" />
        <Button onPress={() => router.push('/replay')} size="md" title="Replay a rug" variant="secondary" />
      </Card>
      {account ? (
        <>
          <TradeList owner={account.address} />
          <WalletCard address={account.address} />
        </>
      ) : (
        <Card>
          <T accessibilityRole="header" v="title">
            Trade face to face, with a watch on the deal
          </T>
          <T>
            The seller’s tokens lock in escrow on Solana before you meet. While you travel, a watchdog checks the token
            on CoinGecko and raises an alarm if something is wrong.
          </T>
          <T color="ink-muted" v="body-sm">
            Connect a wallet to get devnet test funds and see your trades.
          </T>
        </Card>
      )}
      <AccountFeatureIndex />
    </Screen>
  )
}
