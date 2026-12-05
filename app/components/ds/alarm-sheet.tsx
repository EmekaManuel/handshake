import { PropsWithChildren, ReactNode, useEffect } from 'react'
import { ScrollView, View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'

/**
 * The full-screen alarm. The orange hero is the only large alarm surface in the app; text on it is
 * on-alarm, never white.
 */
export function AlarmSheet({
  kicker,
  title,
  messages,
  ringing,
  facts,
  actions,
  footer = 'Nothing moves until you both agree. The coins stay locked.',
  children,
}: PropsWithChildren<{
  kicker: string
  title: string
  messages: string[]
  ringing: boolean
  facts?: { label: string; value: string }[]
  actions: ReactNode
  footer?: string
}>) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <ScrollView
      accessibilityViewIsModal
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: c.surface }}
    >
      <View
        accessibilityLiveRegion="assertive"
        style={{
          backgroundColor: c.alarm,
          gap: space[2],
          paddingBottom: space[6],
          paddingHorizontal: space[6],
          paddingTop: space[8] + insets.top,
        }}
      >
        <Bell ringing={ringing} />
        <T color="on-alarm" style={{ letterSpacing: 0.8, textTransform: 'uppercase' }} v="label">
          {kicker}
        </T>
        <T accessibilityRole="header" color="on-alarm" v="title-lg">
          {title}
        </T>
        {messages.map((message) => (
          <T color="on-alarm" key={message}>
            {message}
          </T>
        ))}
      </View>
      <View style={{ flex: 1, gap: space[4], padding: space[6], paddingBottom: space[6] + insets.bottom }}>
        {facts ? (
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            {facts.map((fact) => (
              <View key={fact.label} style={{ flex: 1, gap: 2 }}>
                <T color="ink-muted" v="caption">
                  {fact.label}
                </T>
                <T adjustsFontSizeToFit numberOfLines={1} v="headline">
                  {fact.value}
                </T>
              </View>
            ))}
          </View>
        ) : null}
        {children}
        <View style={{ gap: space[2] }}>{actions}</View>
        <T center color="ink-muted" v="caption">
          {footer}
        </T>
      </View>
    </ScrollView>
  )
}

function Bell({ ringing }: { ringing: boolean }) {
  const { c } = useTheme()
  const still = useReducedMotion()
  const pulse = useSharedValue(0)
  const live = ringing && !still
  useEffect(() => {
    if (!live) return
    pulse.set(0)
    pulse.set(withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.ease) }), -1))
    return () => cancelAnimation(pulse)
  }, [live, pulse])
  const ring = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - pulse.value),
    transform: [{ scale: 0.85 + 0.4 * pulse.value }],
  }))
  return (
    <View style={{ height: 60, marginBottom: space[2], width: 60 }}>
      {live ? (
        <Animated.View
          style={[
            {
              borderColor: c['on-alarm'],
              borderRadius: radius.pill,
              borderWidth: 2,
              bottom: -8,
              left: -8,
              position: 'absolute',
              right: -8,
              top: -8,
            },
            ring,
          ]}
        />
      ) : null}
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c['on-alarm'],
          borderRadius: radius.pill,
          height: 60,
          justifyContent: 'center',
          width: 60,
        }}
      >
        <Icon color="alarm" name="bell" size={30} />
      </View>
    </View>
  )
}
