import { View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { T } from '@/components/ds/text'
import { setSplashTarget, useSplashPlaying } from '@/features/splash/splash-state'
import { fonts, space, useTheme } from '@/theme'

/** The working mark: two rounded squares meeting, one sealed in brand, one open in ink. */
export function Mark({ size = 24 }: { size?: number }) {
  const { c } = useTheme()
  return (
    <Svg height={size} viewBox="0 0 24 24" width={size}>
      <Rect fill={c.brand} height={13} rx={4} width={13} x={1.5} y={7} />
      <Rect fill="none" height={12} rx={3.5} stroke={c.ink} strokeWidth={2.25} width={12} x={9.25} y={3.75} />
    </Svg>
  )
}

export function Logo({ size = 22 }: { size?: number }) {
  // While the opening animation runs, its flying mark stands in for this one.
  const waiting = useSplashPlaying()
  return (
    <View
      accessibilityLabel="Handshake"
      accessible
      style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}
    >
      <View collapsable={false} ref={setSplashTarget} style={{ opacity: waiting ? 0 : 1 }}>
        <Mark size={size} />
      </View>
      <T style={{ fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.36 }}>Handshake</T>
    </View>
  )
}
