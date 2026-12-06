import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { AddressChip } from '@/components/ds/address-chip'
import { Attribution } from '@/components/ds/attribution'
import { Badge } from '@/components/ds/badge'
import { Avatar, Card, Loading, Note, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { ColorName, space, useTheme } from '@/theme'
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
  // A Seeker Genesis Token is read from Solana mainnet. It shows which device the wallet belongs to, nothing about the person.
  const seeker = useQuery({
    queryKey: ['seeker', address],
    queryFn: ({ signal }) => apiGet<{ seekerVerified: boolean | null }>(`/api/seeker?address=${address}`, signal),
    staleTime: 10 * 60_000,
    retry: 0,
  })
  if (!card.data) {
    if (card.isPending) return <Loading label={`Reading the ${role.toLowerCase()}’s trading history…`} />
    return (
      <Problem
        message={`Couldn’t load the ${role.toLowerCase()}’s trust card. ${card.error?.message ?? ''}`}
        onRetry={() => void card.refetch()}
      />
    )
  }
  const w = card.data
  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
        <Avatar address={address} />
        <View style={{ flex: 1, gap: 2 }}>
          <T color="ink-muted" v="label">
            {role}
          </T>
          <View style={{ alignItems: 'flex-start' }}>
            <AddressChip address={address} />
          </View>
        </View>
      </View>
      {seeker.data?.seekerVerified ? (
        <View style={{ alignItems: 'flex-start', gap: space[1] }}>
          <Badge dot label="Seeker verified" />
          <T color="ink-muted" v="caption">
            Holds a Seeker Genesis Token. That says which phone it is, not that the person is trustworthy.
          </T>
        </View>
      ) : null}
      {w.isNew ? (
        <Note tone="caution">New wallet: no trading history. Meet somewhere public and start small.</Note>
      ) : (
        <History card={w} />
      )}
      <T color="ink-muted" v="caption">
        From this address’s Solana mainnet history.
      </T>
      <Attribution />
    </Card>
  )
}

function History({ card: w }: { card: WalletCard }) {
  const { c } = useTheme()
  const age = w.firstSeen
    ? `${grouped(w.ageDays!)}${w.ageIsAtLeast ? '+' : ''} days`
    : w.missing.includes('wallet age')
      ? null
      : w.trades
        ? 'Over a year'
        : 'No trades in a year'
  const pnl = w.realizedPnlUsd
  const h = w.holdings
  return (
    <View style={{ borderTopColor: c.line, borderTopWidth: 1, gap: space[3], paddingTop: space[3] }}>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <Stat label="Wallet age" value={age} />
        <Stat label="Trades" value={w.trades === null ? null : `${grouped(w.trades)}${w.tradesAtLeast ? '+' : ''}`} />
        <Stat
          color={pnl === null ? undefined : pnl < 0 ? 'alarm-ink' : 'brand-ink'}
          label="Realised PnL"
          value={pnl === null ? null : signedUsd(pnl)}
        />
      </View>
      <Stat
        color={h?.highRiskSharePct ? 'alarm-ink' : undefined}
        label="Holdings in High-risk tokens"
        value={h ? (h.highRiskSharePct === null ? 'Nothing priced held' : `${h.highRiskSharePct}%`) : null}
        wide
      />
      {h?.highRiskTokens.length ? (
        <T color="alarm-ink" v="body-sm">
          High risk: {h.highRiskTokens.map((t) => `${t.symbol} (${t.score}/100)`).join(', ')}
        </T>
      ) : null}
      {h && h.totalUsd - h.checkedUsd > 1 ? (
        <T color="ink-muted" v="caption">
          Share of the ${grouped(h.checkedUsd)} checked, out of ${grouped(h.totalUsd)} held.
        </T>
      ) : null}
    </View>
  )
}

function Stat({
  label,
  value,
  color,
  wide,
}: {
  label: string
  value: string | null
  color?: ColorName
  wide?: boolean
}) {
  return (
    <View style={{ flex: wide ? undefined : 1, gap: 2 }}>
      <T color="ink-muted" v="caption">
        {label}
      </T>
      <T color={value === null ? 'ink-muted' : (color ?? 'ink')} v="headline">
        {value ?? 'Not checked'}
      </T>
    </View>
  )
}
