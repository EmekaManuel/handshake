import { useEffect, useEffectEvent } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { fonts, radius, space, useTheme } from '@/theme'

const SHOWN_MS = 4_000

/** A passing confirmation or error. Gone after 4 seconds. */
export function Snackbar({
  message,
  failed,
  onRetry,
  onDone,
}: {
  message: string
  failed?: boolean
  onRetry?: () => void
  onDone: () => void
}) {
  const { c, shadow } = useTheme()
  const done = useEffectEvent(onDone)
  useEffect(() => {
    const timer = setTimeout(() => done(), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [message])
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        alignItems: 'center',
        backgroundColor: c.ink,
        borderRadius: radius.md,
        boxShadow: shadow.sheet,
        flexDirection: 'row',
        gap: space[2],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      }}
    >
      <Icon color="bg" name={failed ? 'alert' : 'check'} size={18} />
      <T color="bg" style={{ flex: 1, fontFamily: fonts.medium }} v="body-sm">
        {message}
      </T>
      {onRetry ? (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onRetry}>
          <T color="bg" style={{ fontFamily: fonts.semibold, textDecorationLine: 'underline' }} v="body-sm">
            Retry
          </T>
        </Pressable>
      ) : null}
    </View>
  )
}
