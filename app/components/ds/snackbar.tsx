import { useEffect, useEffectEvent } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { fonts, radius, space, useTheme } from '@/theme'
import { errorDetails, formatError } from '@/utils/format-error'
import { Disclosure } from './disclosure'

const SHOWN_MS = 4_000

/** Confirmations fade. Errors stay readable until retried or closed. */
export function Snackbar({
  message,
  onRetry,
  onDone,
  error,
}: ({ message: string; error?: never } | { error: Error; message?: never }) & {
  onRetry?: () => void
  onDone: () => void
}) {
  const { c, shadow } = useTheme()
  const done = useEffectEvent(onDone)
  useEffect(() => {
    if (error) return
    const timer = setTimeout(() => done(), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [error, message])
  const raw = errorDetails(error)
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
      <Icon color="bg" name={error ? 'alert' : 'check'} size={18} />
      <View style={{ flex: 1 }}>
        <T color="bg" style={{ fontFamily: fonts.medium }} v="body-sm">
          {error ? formatError(error, 'Couldn’t get practice money. Retry in a moment.') : message}
        </T>
        {raw ? (
          <Disclosure color="bg" label="Details">
            {raw}
          </Disclosure>
        ) : null}
      </View>
      {onRetry ? (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onRetry}>
          <T color="bg" style={{ fontFamily: fonts.semibold, textDecorationLine: 'underline' }} v="body-sm">
            Retry
          </T>
        </Pressable>
      ) : null}
      {error ? (
        <Pressable accessibilityLabel="Close message" accessibilityRole="button" hitSlop={10} onPress={onDone}>
          <Icon color="bg" name="x" size={18} />
        </Pressable>
      ) : null}
    </View>
  )
}
