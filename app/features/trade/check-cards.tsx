import { View } from 'react-native'
import { AmountDisplay } from '@/components/ds/amount-display'
import { Attribution } from '@/components/ds/attribution'
import { Card, Loading, Problem } from '@/components/ds/card'
import { Disclosure } from '@/components/ds/disclosure'
import { Icon } from '@/components/ds/icon'
import { RateBand } from '@/components/ds/rate-band'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'
import { Quote, RiskResult } from '@/utils/api'
import { naira, nairaRate, nairaTotal, tokens } from '@/utils/format'
import { riskReason } from '@/utils/market-copy'
import { STABLE_MINTS } from '@/utils/mints'

type Q<T> = { data: T | undefined; isPending: boolean; error: Error | null; refetch: () => unknown }

/** Today's naira rate against its 7-day range, then what the buyer pays for this amount. */
export function QuoteCard({ query, symbol }: { query: Q<Quote>; symbol: string }) {
  const q = query.data
  if (!q) {
    if (query.isPending) return <Loading label="Getting the naira rate…" />
    return (
      <Problem
        error={query.error}
        message="Couldn’t load the naira rate. Retry before you agree."
        onRetry={() => void query.refetch()}
      />
    )
  }
  // Without the token's own history the range is the naira against the dollar, which only describes a token worth about $1.
  const dollarLike = Math.abs(q.priceUsd - 1) < 0.05
  const week = q.sevenDayUnit === 'token' || dollarLike ? q.sevenDay : null
  const headline = `${nairaRate(q.ngnPerToken)} per ${symbol}`
  return (
    <>
      {week ? (
        <RateBand
          bandPct={q.band.pct}
          detail={
            q.sevenDayUnit === 'token'
              ? `${symbol} today: ${nairaRate(week.current)} per coin.`
              : `Today: ${naira(week.current, 2)} per $1.`
          }
          headline={headline}
          high={week.high}
          low={week.low}
          rangeLabel={(n) => (q.sevenDayUnit === 'token' ? nairaRate(n) : naira(n))}
          today={week.current}
        />
      ) : (
        <Card>
          <View>
            <T color="ink-muted" v="label">
              Today’s rate
            </T>
            <T v="headline">{headline}</T>
          </View>
          <T color="ink-muted" v="body-sm">
            We don’t have a 7-day range for this coin. Check today’s rate before you agree.
          </T>
          <Attribution />
        </Card>
      )}
      <Card>
        <AmountDisplay
          detail={`${tokens(q.amount)} ${symbol} · typical offer ${nairaTotal(q.band.low)} to ${nairaTotal(q.band.high)}`}
          label="Buyer pays you in cash"
          naira={q.nairaMid}
          size="md"
        />
        <Attribution />
      </Card>
    </>
  )
}

const levelColors = { Low: 'brand', Medium: 'caution', High: 'alarm' } as const

export function RiskCard({
  query,
  mint,
  symbol,
  sellability,
}: {
  query: Q<RiskResult>
  mint: string
  symbol: string
  sellability?: Quote['sellability']
}) {
  const { c } = useTheme()
  const r = query.data
  if (!r) {
    if (query.isPending) return <Loading label="Checking the coin’s risk…" />
    return (
      <Problem
        error={query.error}
        message="Couldn’t check this coin’s risk. Retry before you trade."
        onRetry={() => void query.refetch()}
      />
    )
  }
  // Official stablecoins are only scored on liquidity, so a clean result has nothing to add.
  if (STABLE_MINTS.has(mint) && r.reasons.length === 0 && r.missing.length === 0) return null
  // No score at all, or a clean one with checks missing: nothing bad was seen, which isn't the same as safe.
  const incomplete = r.level === 'Unknown' || (r.reasons.length === 0 && r.missing.length > 0)
  const fill = c[r.level === 'Unknown' || incomplete ? 'caution' : levelColors[r.level]]
  const reasonColor = r.level === 'High' ? 'alarm-ink' : 'caution-ink'
  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}>
          <T color="ink-muted" v="label">
            Coin risk check
          </T>
          <T v="headline">
            {symbol} · {incomplete ? 'Not fully checked' : `${r.level} risk`}
          </T>
        </View>
        {incomplete ? null : (
          <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 2 }}>
            <T v="title">{r.score}</T>
            <T color="ink-muted" v="caption">
              /100
            </T>
          </View>
        )}
      </View>
      <View
        accessibilityLabel={incomplete ? 'Risk check incomplete' : `Risk check score ${r.score} out of 100`}
        accessible
        style={{ backgroundColor: c['surface-sunken'], borderRadius: radius.pill, height: 8, overflow: 'hidden' }}
      >
        <View
          style={{ backgroundColor: fill, borderRadius: radius.pill, height: 8, width: incomplete ? 0 : `${r.score}%` }}
        />
      </View>
      <View style={{ gap: space[2] }}>
        {sellability && sellability.level !== 'ok' ? (
          <Reason
            color={sellability.level === 'block' ? 'alarm-ink' : 'caution-ink'}
            icon="alert"
            text={sellability.message}
          />
        ) : sellability ? (
          <Reason color="brand-ink" icon="check" text={sellability.message} />
        ) : null}
        {r.reasons.length === 0 && !incomplete ? (
          <Reason color="brand-ink" icon="check" text="No warning signs found." />
        ) : null}
        {r.reasons.map((reason) => (
          <Reason color={reasonColor} icon="alert" key={reason} text={riskReason(reason)} />
        ))}
        {r.missing.length > 0 ? (
          <Reason
            color={incomplete ? 'caution-ink' : 'ink-muted'}
            icon="help"
            text="Some checks are missing. Choose another coin if you’re unsure."
          />
        ) : null}
      </View>
      <Disclosure label="What does this mean?">
        We look at who owns the coins and how easy they are to sell. More warning signs mean a lower score.
      </Disclosure>
      <Attribution />
    </Card>
  )
}

function Reason({
  icon,
  color,
  text,
}: {
  icon: 'check' | 'alert' | 'help'
  color: 'brand-ink' | 'caution-ink' | 'alarm-ink' | 'ink-muted'
  text: string
}) {
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      <View style={{ paddingTop: 1 }}>
        <Icon color={color} name={icon} size={18} />
      </View>
      <T style={{ flex: 1 }} v="body-sm">
        {text}
      </T>
    </View>
  )
}
