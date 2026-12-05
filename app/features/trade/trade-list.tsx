import { PublicKey } from '@solana/web3.js'
import { useQueries } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Attribution } from '@/components/ds/attribution'
import { Button } from '@/components/ds/button'
import { Loading, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { TradeCard } from '@/components/ds/trade-card'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { Trade } from '@/features/escrow/escrow-client'
import { useMyTrades, useTradeTerms } from '@/features/escrow/use-trades'
import { tradeTokens } from '@/features/trade/use-requote'
import { loadAlarmHistory } from '@/features/watchdog/alarm-storage'
import { space } from '@/theme'
import { clock, nairaTotal, short, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'

export function TradeList({ owner }: { owner: PublicKey }) {
  const trades = useMyTrades(owner)
  const now = useNow()
  const me = owner.toBase58()
  const open = trades.data ?? []
  // Alarms this phone has seen and not seen clear.
  const histories = useQueries({
    queries: open.map((t) => ({
      queryKey: ['alarms', t.address],
      queryFn: () => loadAlarmHistory(t.address),
      staleTime: Infinity,
    })),
  })
  const alarmed = new Set(open.filter((_, i) => histories[i]?.data?.some((e) => !e.clearedAt)).map((t) => t.address))
  // Alarms first, then the soonest to expire (the order they arrive in).
  const sorted = [...open].sort((a, b) => Number(alarmed.has(b.address)) - Number(alarmed.has(a.address)))

  return (
    <View style={{ gap: space[3] }}>
      <T accessibilityRole="header" v="title">
        Your trades
      </T>
      {trades.isPending ? <Loading label="Looking on devnet…" /> : null}
      {trades.isError ? (
        <Problem message="Couldn’t read trades from devnet." onRetry={() => void trades.refetch()} />
      ) : null}
      {!trades.isError && trades.data?.length === 0 ? (
        <T color="ink-muted">No open trades. Trades you sell or buy appear here.</T>
      ) : null}
      {sorted.map((t) => (
        <Row alarm={alarmed.has(t.address)} key={t.address} now={now} selling={t.seller === me} trade={t} />
      ))}
      {sorted.length > 0 ? <Attribution /> : null}
      {trades.data ? (
        <Button
          icon="refresh"
          loading={trades.isFetching}
          onPress={() => void trades.refetch()}
          size="md"
          title="Refresh trades"
          variant="ghost"
        />
      ) : null}
    </View>
  )
}

function Row({ trade, selling, alarm, now }: { trade: Trade; selling: boolean; alarm: boolean; now: number }) {
  const router = useRouter()
  const terms = useTradeTerms(trade.address, trade, false)
  const count = tradeTokens(trade)
  const left = trade.expiryTs - now
  const naira = count !== null && terms.data ? nairaTotal(count * terms.data.ngnPerToken) : null
  const time = left > 0 ? `expires in ${clock(left)}` : 'time ran out'
  return (
    <TradeCard
      amount={count === null ? `units of ${short(trade.mint)}` : `${tokens(count)} ${TEST_TOKEN_SYMBOL}`}
      counterparty={selling ? trade.buyer : trade.seller}
      onPress={() => router.push({ pathname: '/trade/[pda]', params: { pda: trade.address } })}
      selling={selling}
      status={alarm ? 'alarm' : left > 0 ? 'locked' : 'expired'}
      value={naira ? `${naira} · ${time}` : time}
    />
  )
}
