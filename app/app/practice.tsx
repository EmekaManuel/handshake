import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Button } from '@/components/ds/button'
import { Card, Problem } from '@/components/ds/card'
import { Screen } from '@/components/ds/screen'
import { T } from '@/components/ds/text'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { TradeRoomScreen } from '@/features/trade/trade-room-screen'
import { PracticeTrade, apiPost } from '@/utils/api'

export default function Practice() {
  const { account } = useMobileWallet()
  const buyer = account?.address.toBase58()
  return <PracticeSession buyer={buyer} key={buyer} />
}

function PracticeSession({ buyer }: { buyer: string | undefined }) {
  const refresh = useRefreshChain()
  const start = useMutation({
    mutationFn: (address: string) => apiPost<PracticeTrade>('/api/practice/start', { buyer: address }),
    onSuccess: () => void refresh(),
  })
  if (start.data) {
    return <TradeRoomScreen address={start.data.trade} practiceSeller={start.data.seller} showInvite={false} />
  }
  return (
    <Screen
      actions={
        buyer ? (
          <Button loading={start.isPending} onPress={() => start.mutate(buyer)} title="Start practice trade" />
        ) : (
          <AccountFeatureConnect />
        )
      }
      title="Practice trade"
    >
      <Card>
        <T accessibilityRole="header" v="headline">
          Try a trade with a practice seller
        </T>
        <T>1. The practice seller locks 25 practice USDT for you.</T>
        <T>2. Play the replay to see what an alarm looks like.</T>
        <T>3. Confirm a code in your wallet to get the coins.</T>
        <T color="ink-muted" v="body-sm">
          All you need is a connected wallet. No cash changes hands.
        </T>
      </Card>
      {start.error ? (
        <Problem
          error={start.error}
          message="Couldn’t start practice. Retry to continue."
          onRetry={() => buyer && start.mutate(buyer)}
        />
      ) : null}
    </Screen>
  )
}
