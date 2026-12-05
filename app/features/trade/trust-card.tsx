import { useQuery } from '@tanstack/react-query'
import { Text, View } from 'react-native'
import { Card, ErrorBox, Loading, TextLink, colors } from '@/components/ui'
import { WalletCard, apiGet } from '@/utils/api'
import { grouped, signedUsd } from '@/utils/format'

/** The other party's mainnet history, read by CoinGecko. Solana addresses are the same on devnet. */
export function TrustCard({ address, role }: { address: string; role: 'Buyer' | 'Seller' }) {
  const card = useQuery({
    queryKey: ['wallet', address],
    queryFn: ({ signal }) => apiGet<WalletCard>(`/api/wallet?address=${address}`, signal),
    staleTime: 5 * 60_000,
    retry: 1,
  })
  if (!card.data) {
    if (card.isPending) return <Loading label={`Reading the ${role.toLowerCase()}’s trading history…`} />
    return (
      <View style={{ gap: 4 }}>
        <ErrorBox message={`Couldn’t load the ${role.toLowerCase()}’s trust card. ${card.error?.message ?? ''}`} />
        <TextLink label="Try again" onPress={() => void card.refetch()} />
      </View>
    )
  }
  const w = card.data
  return (
    <Card title={`${role}’s trust card`}>
      {w.isNew ? (
        <View style={{ backgroundColor: '#fef7e0', borderRadius: 6, gap: 4, padding: 10 }}>
          <Text style={{ color: colors.amber, fontSize: 18, fontWeight: '700' }}>New wallet: no trading history</Text>
          <Text style={{ color: colors.amber }}>
            Treat that as a warning sign. A fresh address costs nothing to make.
          </Text>
        </View>
      ) : (
        <History card={w} />
      )}
      <Text style={{ color: colors.grey, fontSize: 12 }}>From this address’s Solana mainnet history.</Text>
    </Card>
  )
}

function History({ card: w }: { card: WalletCard }) {
  const age = w.firstSeen
    ? `${grouped(w.ageDays!)}${w.ageIsAtLeast ? '+' : ''} days`
    : w.missing.includes('wallet age')
      ? null
      : 'no trades in the past year'
  const h = w.holdings
  return (
    <View style={{ gap: 6 }}>
      <Fact label="Trading for" value={age} />
      <Fact label="Trades" value={w.trades === null ? null : `${grouped(w.trades)}${w.tradesAtLeast ? '+' : ''}`} />
      <Fact
        color={w.realizedPnlUsd !== null && w.realizedPnlUsd < 0 ? colors.red : undefined}
        label="Realised profit or loss"
        value={w.realizedPnlUsd === null ? null : signedUsd(w.realizedPnlUsd)}
      />
      <Fact
        color={h?.highRiskSharePct ? colors.red : undefined}
        label="Holdings in High-risk tokens"
        value={h ? (h.highRiskSharePct === null ? 'nothing priced held' : `${h.highRiskSharePct}%`) : null}
      />
      {h?.highRiskTokens.length ? (
        <Text style={{ color: colors.red }}>
          High risk: {h.highRiskTokens.map((t) => `${t.symbol} (${t.score}/100)`).join(', ')}
        </Text>
      ) : null}
      {h && h.totalUsd - h.checkedUsd > 1 ? (
        <Text style={{ color: colors.grey }}>
          Share of the ${grouped(h.checkedUsd)} checked, out of ${grouped(h.totalUsd)} held.
        </Text>
      ) : null}
    </View>
  )
}

function Fact({ label, value, color }: { label: string; value: string | null; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
      <Text>{label}</Text>
      <Text
        style={{ color: value === null ? colors.grey : color, flexShrink: 1, fontWeight: '700', textAlign: 'right' }}
      >
        {value ?? 'couldn’t check'}
      </Text>
    </View>
  )
}
