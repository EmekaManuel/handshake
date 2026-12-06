import { PublicKey } from '@solana/web3.js'
import { useQueries } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { Attribution } from '@/components/ds/attribution'
import { Icon } from '@/components/ds/icon'
import { Loading, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { TradeCard } from '@/components/ds/trade-card'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { Trade } from '@/features/escrow/escrow-client'
import { useMyTrades, useTradeTerms } from '@/features/escrow/use-trades'
import { tradeTokens } from '@/features/trade/use-requote'
import { loadAlarmHistory } from '@/features/watchdog/alarm-storage'
import { control, radius, space, useTheme } from '@/theme'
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
    <View style={{ gap: space[3], marginTop: space[3] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row' }}>
        <T accessibilityRole="header" style={{ flex: 1 }} v="title">
          Your trades
        </T>
        <RefreshButton busy={trades.isFetching} onPress={() => void trades.refetch()} />
      </View>
      {trades.isPending ? <Loading label="Looking for your trades…" /> : null}
      {trades.isError ? (
        <Problem
          error={trades.error}
          message="Couldn’t load your trades. Check your connection and retry."
          onRetry={() => void trades.refetch()}
        />
      ) : null}
      {!trades.isError && trades.data?.length === 0 ? <Empty /> : null}
      {sorted.map((t) => (
        <Row alarm={alarmed.has(t.address)} key={t.address} now={now} selling={t.seller === me} trade={t} />
      ))}
      {sorted.length > 0 ? <Attribution /> : null}
    </View>
  )
}

function RefreshButton({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityLabel="Refresh trades"
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={busy}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? c['surface-sunken'] : 'transparent',
        borderRadius: radius.pill,
        height: control.md,
        justifyContent: 'center',
        marginRight: -space[2],
        marginVertical: -space[2],
        width: control.md,
      })}
    >
      {busy ? <ActivityIndicator color={c['ink-muted']} size="small" /> : <Icon color="ink-muted" name="refresh" />}
    </Pressable>
  )
}

function Empty() {
  const { c } = useTheme()
  return (
    <View
      style={{
        borderColor: c['line-strong'],
        borderRadius: radius.lg,
        borderStyle: 'dashed',
        borderWidth: 1.5,
        flexDirection: 'row',
        gap: space[3],
        padding: space[4],
      }}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c['surface-sunken'],
          borderRadius: radius.md,
          height: 40,
          justifyContent: 'center',
          width: 40,
        }}
      >
        <Icon color="ink-muted" name="lock" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline">No open trades yet</T>
        <T color="ink-muted" v="body-sm">
          Lock coins for a buyer, or try a practice trade first.
        </T>
      </View>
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
