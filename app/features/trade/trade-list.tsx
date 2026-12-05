import { PublicKey } from '@solana/web3.js'
import { useRouter } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Card, colors, TextLink } from '@/components/ui'
import { TEST_MINT, TEST_TOKEN_DECIMALS, TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { fromBaseUnits } from '@/features/escrow/amounts'
import { useMyTrades } from '@/features/escrow/use-trades'
import { clock, short, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'

export function TradeList({ owner }: { owner: PublicKey }) {
  const trades = useMyTrades(owner)
  const router = useRouter()
  const now = useNow()
  const me = owner.toBase58()

  return (
    <Card title="My open trades">
      {trades.isPending ? <Text style={{ color: colors.grey }}>Looking on devnet…</Text> : null}
      {trades.isError ? <Text style={{ color: colors.red }}>Couldn’t read trades from devnet.</Text> : null}
      {trades.data?.length === 0 ? <Text style={{ color: colors.grey }}>None yet.</Text> : null}
      {trades.data?.map((t) => {
        const selling = t.seller === me
        const left = t.expiryTs - now
        const amount =
          t.mint === TEST_MINT
            ? `${tokens(fromBaseUnits(t.amount, TEST_TOKEN_DECIMALS))} ${TEST_TOKEN_SYMBOL}`
            : 'Other token'
        return (
          <Pressable
            accessibilityRole="button"
            key={t.address}
            onPress={() => router.push({ pathname: '/trade/[pda]', params: { pda: t.address } })}
            style={{ borderColor: '#d1d1d1', borderRadius: 4, borderWidth: 1, gap: 2, padding: 10 }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '700' }}>
                {selling ? 'Selling' : 'Buying'} {amount}
              </Text>
              <Text style={{ color: left > 0 ? colors.green : colors.amber, fontWeight: '700' }}>
                {left > 0 ? clock(left) : 'Expired'}
              </Text>
            </View>
            <Text style={{ color: colors.grey }}>
              {selling ? `Buyer ${short(t.buyer)}` : `Seller ${short(t.seller)}`} · trade {short(t.address)}
            </Text>
          </Pressable>
        )
      })}
      <View style={{ alignItems: 'center' }}>
        <TextLink label={trades.isFetching ? 'Refreshing…' : 'Refresh'} onPress={() => void trades.refetch()} />
      </View>
    </Card>
  )
}
