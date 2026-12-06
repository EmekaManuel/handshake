import { View } from 'react-native'
import { Attribution } from '@/components/ds/attribution'
import { Badge } from '@/components/ds/badge'
import { Card } from '@/components/ds/card'
import { Disclosure } from '@/components/ds/disclosure'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'

/**
 * Where today sits on the 7-day range, with the fair band around the agreed rate. `today`, `low`, `high`
 * and `agreed` share one unit, whatever `rangeLabel` prints.
 */
export function RateBand({
  headline,
  detail,
  today,
  low,
  high,
  agreed = today,
  bandPct,
  rangeLabel,
}: {
  headline: string
  detail?: string
  today: number
  low: number
  high: number
  agreed?: number
  /** Fraction either side of agreed: 0.015 is ±1.5%. */
  bandPct: number
  rangeLabel: (n: number) => string
}) {
  const { c } = useTheme()
  const span = Math.max(high - low, 1e-9)
  const at = (v: number) => Math.max(0, Math.min(100, ((v - low) / span) * 100))
  const from = at(agreed * (1 - bandPct))
  const to = at(agreed * (1 + bandPct))
  const inside = Math.abs(today - agreed) / agreed <= bandPct
  return (
    <Card>
      <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}>
          <T color="ink-muted" v="label">
            Today’s rate
          </T>
          <T v="headline">{headline}</T>
        </View>
        <Badge
          dot
          label={agreed === today ? 'Market estimate' : inside ? 'Near agreed price' : 'Away from agreed price'}
          tone={inside ? 'brand' : 'caution'}
        />
      </View>
      <View
        accessibilityLabel={`7-day range ${rangeLabel(low)} to ${rangeLabel(high)}. Today ${rangeLabel(today)}.`}
        accessible
        style={{ backgroundColor: c['surface-sunken'], borderRadius: radius.pill, height: 8, marginVertical: space[1] }}
      >
        <View
          style={{
            backgroundColor: c.brand,
            borderRadius: radius.pill,
            bottom: 0,
            left: `${from}%`,
            position: 'absolute',
            top: 0,
            width: `${Math.max(to - from, 1)}%`,
          }}
        />
        <View
          style={{
            backgroundColor: c.surface,
            borderColor: c.ink,
            borderRadius: 9,
            borderWidth: 3,
            height: 18,
            left: `${at(today)}%`,
            marginLeft: -9,
            position: 'absolute',
            top: -5,
            width: 18,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T color="ink-muted" v="caption">
          7-day low {rangeLabel(low)}
        </T>
        <T color="ink-muted" v="caption">
          7-day high {rangeLabel(high)}
        </T>
      </View>
      {detail ? (
        <T color="ink-muted" v="body-sm">
          {detail}
        </T>
      ) : null}
      {!inside ? (
        <T color="caution-ink" v="body-sm">
          The price is away from the agreed rate. Check it before you pay.
        </T>
      ) : null}
      <Disclosure label="What does this mean?">
        This shows the highest and lowest prices over seven days. The dot shows today’s rate.
      </Disclosure>
      <Attribution />
    </Card>
  )
}
