import { View } from 'react-native'
import { T } from '@/components/ds/text'
import { space } from '@/theme'
import { nairaTotal } from '@/utils/format'

/** Naira first: the biggest number on the screen, with the token amount and rate beneath it. */
export function AmountDisplay({
  label,
  naira,
  detail,
  size = 'lg',
  center,
}: {
  label?: string
  naira: number
  detail: string
  size?: 'lg' | 'md'
  center?: boolean
}) {
  return (
    <View style={{ alignItems: center ? 'center' : 'flex-start', gap: space[1] }}>
      {label ? (
        <T center={center} color="ink-muted" v="label">
          {label}
        </T>
      ) : null}
      <T adjustsFontSizeToFit numberOfLines={1} v={size === 'lg' ? 'display' : 'title-lg'}>
        {nairaTotal(naira)}
      </T>
      <T center={center} color="ink-muted" v="body-sm">
        {detail}
      </T>
    </View>
  )
}
