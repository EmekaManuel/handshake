// The mark as the welcome hero draws it, also used by the splash on its way there.
import Svg, { Rect } from 'react-native-svg'

export const HeroFilled = ({ color, size }: { color: string; size: number }) => (
  <Svg height={size} viewBox="0 0 24 24" width={size}>
    <Rect fill={color} height={13} rx={4} width={13} x={1.5} y={7} />
  </Svg>
)

export const HeroOpen = ({ color, size }: { color: string; size: number }) => (
  <Svg height={size} viewBox="0 0 24 24" width={size}>
    <Rect fill="none" height={12} rx={3.5} stroke={color} strokeWidth={1.6} width={12} x={9.25} y={3.75} />
  </Svg>
)
