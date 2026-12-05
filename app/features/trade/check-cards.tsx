import { Text, View } from 'react-native'
import { Card, ErrorBox, Loading, colors } from '@/components/ui'
import { Quote, RiskResult } from '@/utils/api'
import { grouped, naira, nairaTotal, tokens } from '@/utils/format'

type Q<T> = { data: T | undefined; isPending: boolean; error: Error | null }

/** Naira value of the trade, with where today's rate sits in the last 7 days. */
export function QuoteCard({ query }: { query: Q<Quote> }) {
  const q = query.data
  if (!q) {
    if (query.isPending) return <Loading label="Getting the naira rate…" />
    return <ErrorBox message={`Couldn’t load the naira rate. ${query.error?.message ?? ''}`} />
  }
  const r = q.sevenDay
  return (
    <Card title="Naira rate">
      <Text style={{ fontSize: 26, fontWeight: '700' }}>{nairaTotal(q.nairaMid)}</Text>
      <Text>
        Fair band {nairaTotal(q.band.low)} – {nairaTotal(q.band.high)} (±{(q.band.pct * 100).toFixed(1)}%)
      </Text>
      <Text style={{ color: colors.grey }}>
        {tokens(q.amount)} tokens × ${q.priceUsd.toPrecision(4)} × {naira(q.ngnPerUsd, 2)} per $1
      </Text>
      {r ? (
        <View style={{ gap: 4, marginTop: 6 }}>
          <Text style={{ fontWeight: '600' }}>Today vs the last 7 days (₦ per $1)</Text>
          <View style={{ backgroundColor: '#e0e0e0', borderRadius: 4, height: 8, justifyContent: 'center' }}>
            <View
              style={{
                backgroundColor: colors.blue,
                borderColor: '#fff',
                borderRadius: 7,
                borderWidth: 2,
                height: 14,
                left: `${Math.round(r.position * 100)}%`,
                marginLeft: -7,
                position: 'absolute',
                width: 14,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text>Low {naira(r.low)}</Text>
            <Text>High {naira(r.high)}</Text>
          </View>
          <Text style={{ color: colors.grey }}>
            Today {naira(r.current)}, {grouped(r.position * 100)}% of the way up the range.
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

export function RiskCard({ query }: { query: Q<RiskResult> }) {
  const r = query.data
  if (!r) {
    if (query.isPending) return <Loading label="Scoring the risk…" />
    return <ErrorBox message={`Couldn’t load the risk score. ${query.error?.message ?? ''}`} />
  }
  const color = r.level === 'Low' ? colors.green : r.level === 'Medium' ? colors.amber : colors.red
  return (
    <Card title="Risk">
      <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8 }}>
        <Text style={{ color, fontSize: 32, fontWeight: '700' }}>{r.score}</Text>
        <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{r.level} risk</Text>
        <Text style={{ color: colors.grey }}>/ 100</Text>
      </View>
      {r.reasons.length === 0 ? (
        <Text>No red flags found.</Text>
      ) : (
        r.reasons.map((reason) => <Text key={reason}>• {reason}</Text>)
      )}
      {r.missing.length > 0 ? (
        <Text style={{ color: colors.grey }}>Couldn’t check: {r.missing.join(', ')}.</Text>
      ) : null}
    </Card>
  )
}
