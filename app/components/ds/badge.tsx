import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { T } from '@/components/ds/text'
import { fonts, radius, useTheme } from '@/theme'
import { Tone, toneColors } from './tone'

/** A one- or two-word status. `pulse` is only for things that are live right now. */
export function Badge({
  tone = 'neutral',
  dot,
  pulse,
  label,
}: {
  tone?: Tone
  dot?: boolean
  pulse?: boolean
  label: string
}) {
  const { c } = useTheme()
  const look = toneColors(tone)
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: c[look.soft],
        borderRadius: radius.pill,
        flexDirection: 'row',
        gap: 6,
        minHeight: 24,
        paddingHorizontal: 10,
      }}
    >
      {dot ? <Dot color={c[look.ink]} pulse={pulse} /> : null}
      <T color={look.ink} style={{ fontFamily: fonts.semibold }} v="caption">
        {label}
      </T>
    </View>
  )
}

function Dot({ color, pulse }: { color: string; pulse?: boolean }) {
  const still = useReducedMotion()
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (!pulse || still) {
      opacity.set(1)
      return
    }
    opacity.set(withRepeat(withTiming(0.3, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true))
    return () => cancelAnimation(opacity)
  }, [pulse, still, opacity])
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return <Animated.View style={[{ backgroundColor: color, borderRadius: 3, height: 6, width: 6 }, animated]} />
}
