import { useLocalSearchParams } from 'expo-router'
import { Problem } from '@/components/ds/card'
import { Screen } from '@/components/ds/screen'
import { TradeRoomScreen } from '@/features/trade/trade-room-screen'
import { MINT_RE } from '@/utils/api'

// Also the target of invite links: handshake://trade/<pda>
export default function Trade() {
  const { pda, invite } = useLocalSearchParams<{ pda: string; invite?: string }>()
  if (!pda || !MINT_RE.test(pda))
    return (
      <Screen title="Trade room">
        <Problem message="This trade code is invalid. Ask for a new invite." />
      </Screen>
    )
  return <TradeRoomScreen address={pda} key={pda} showInvite={invite === '1'} />
}
