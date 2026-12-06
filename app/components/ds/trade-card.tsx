import { Pressable, View } from 'react-native'
import { Badge } from '@/components/ds/badge'
import { Avatar } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { Tone } from '@/components/ds/tone'
import { radius, space, useTheme } from '@/theme'
import { short } from '@/utils/format'

export type TradeCardStatus = 'locked' | 'alarm' | 'expired'

const looks: Record<TradeCardStatus, { tone: Tone; label: string }> = {
  locked: { tone: 'brand', label: 'Locked' },
  alarm: { tone: 'alarm', label: 'Alarm' },
  expired: { tone: 'caution', label: 'Time’s up' },
}

/** One open trade in the Home list; the whole row opens it. */
export function TradeCard({
  selling,
  counterparty,
  amount,
  value,
  status,
  onPress,
}: {
  selling: boolean
  counterparty: string
  amount: string
  /** Naira total and time left. */
  value: string
  status: TradeCardStatus
  onPress: () => void
}) {
  const { c } = useTheme()
  const look = looks[status]
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? c['surface-sunken'] : c.surface,
        borderColor: status === 'alarm' ? c.alarm : c.line,
        borderRadius: radius.lg,
        borderWidth: status === 'alarm' ? 2 : 1,
        flexDirection: 'row',
        gap: space[3],
        paddingHorizontal: space[4] - (status === 'alarm' ? 1 : 0),
        paddingVertical: space[3] - (status === 'alarm' ? 1 : 0),
      })}
    >
      <Avatar address={counterparty} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline">
          {selling ? 'Selling' : 'Buying'} {amount}
        </T>
        <T color="ink-muted" v="body-sm">
          {selling ? 'to' : 'from'}{' '}
          <T color="ink-muted" v="mono">
            {short(counterparty)}
          </T>
        </T>
        <T color="ink-muted" v="caption">
          {value}
        </T>
      </View>
      <Badge dot label={look.label} tone={look.tone} />
    </Pressable>
  )
}
