import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { RefreshControl } from 'react-native'
import { Button } from '@/components/ds/button'
import { Screen } from '@/components/ds/screen'
import { Snackbar } from '@/components/ds/snackbar'
import { NotificationsOff } from '@/features/alarm/permission'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { WrappedSolCard } from '@/features/wallet/wrapped-sol'
import { FirstRunGuide } from '@/features/home/first-run-guide'
import { TryIt } from '@/features/home/try-it'
import { Welcome } from '@/features/home/welcome'
import { TradeList } from '@/features/trade/trade-list'
import { Balance, useFaucet } from '@/features/wallet/balance'
import { WalletPill } from '@/features/wallet/wallet-pill'
import { useTheme } from '@/theme'

export default function HomeScreen() {
  const { account } = useMobileWallet()
  return account ? <Home address={account.address} key={account.address.toBase58()} /> : <Welcome />
}

function Home({ address }: { address: PublicKey }) {
  const router = useRouter()
  const { c } = useTheme()
  const faucet = useFaucet()
  const refresh = useRefreshChain()
  const [pulling, setPulling] = useState(false)
  const sent = faucet.data
  return (
    <Screen
      actions={<Button icon="lock" onPress={() => router.push('/new-trade')} title="New trade" />}
      overlay={
        sent ? (
          <Snackbar
            message={`Sent ${sent.sol} SOL and ${sent.husdt} practice USDT${sent.confirmed ? '' : '. Check your balance in a moment.'}`}
            onDone={faucet.reset}
          />
        ) : faucet.error ? (
          <Snackbar error={faucet.error} onDone={faucet.reset} onRetry={() => faucet.mutate(address.toBase58())} />
        ) : null
      }
      refreshControl={
        <RefreshControl
          colors={[c.brand]}
          onRefresh={() => {
            setPulling(true)
            void refresh().finally(() => setPulling(false))
          }}
          progressBackgroundColor={c.surface}
          refreshing={pulling}
        />
      }
      right={<WalletPill address={address} />}
    >
      <NotificationsOff />
      <Balance address={address} faucet={faucet} />
      <WrappedSolCard owner={address.toBase58()} />
      <TradeList owner={address} />
      <TryIt />
      <FirstRunGuide />
    </Screen>
  )
}
