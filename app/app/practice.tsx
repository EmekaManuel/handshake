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
          Try a trade with the bot
        </T>
        <T>
          The bot locks 25 hUSDT on devnet. You can try the watchdog with a replay, then sign to receive the tokens.
        </T>
        <T color="ink-muted" v="body-sm">
          No cash changes hands.
        </T>
      </Card>
      {start.error ? <Problem message={start.error.message} /> : null}
    </Screen>
  )
}
