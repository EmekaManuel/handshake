import { useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'
import { TradeRoomScreen } from '@/features/trade/trade-room-screen'
import { MINT_RE } from '@/utils/api'

// Also the target of invite links: handshake://trade/<pda>
export default function Trade() {
  const { pda, invite } = useLocalSearchParams<{ pda: string; invite?: string }>()
  if (!pda || !MINT_RE.test(pda)) return <Text style={{ padding: 16 }}>That is not a trade address.</Text>
  return <TradeRoomScreen address={pda} key={pda} showInvite={invite === '1'} />
}
