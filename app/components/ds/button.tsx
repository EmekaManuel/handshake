import { ActivityIndicator, Pressable } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { ColorName, control, fonts, radius, space, useTheme } from '@/theme'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

/** One primary per screen. Verb first, sentence case, with the amount in the label when money moves. */
export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  disabled,
  loading,
}: {
  title: string
  onPress: () => void
  variant?: ButtonVariant
  size?: 'lg' | 'md'
  icon?: IconName
  disabled?: boolean
  loading?: boolean
}) {
  const { c } = useTheme()
  const still = useReducedMotion()
  const off = disabled || loading
  const looks: Record<ButtonVariant, { fill: string; pressed: string; ink: ColorName; border: string }> = {
    primary: { fill: c.brand, pressed: c['brand-hover'], ink: 'on-brand', border: 'transparent' },
    secondary: { fill: c.surface, pressed: c['surface-sunken'], ink: 'ink', border: c['line-strong'] },
    ghost: { fill: 'transparent', pressed: c['surface-sunken'], ink: 'ink', border: 'transparent' },
    danger: { fill: c.alarm, pressed: c.alarm, ink: 'on-alarm', border: 'transparent' },
  }
  const look = looks[variant]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? look.pressed : look.fill,
        borderColor: look.border,
        borderRadius: radius.md,
        borderWidth: 1,
        flexDirection: 'row',
        gap: space[2],
        justifyContent: 'center',
        minHeight: control[size],
        opacity: disabled && !loading ? 0.45 : 1,
        paddingHorizontal: size === 'lg' ? space[6] : space[4],
        paddingVertical: space[2],
        transform: [{ scale: pressed && !still ? 0.98 : 1 }],
      })}
    >
      {loading ? (
        <ActivityIndicator color={c[look.ink]} size="small" />
      ) : icon ? (
        <Icon color={look.ink} name={icon} size={size === 'lg' ? 20 : 18} />
      ) : null}
      <T
        center
        color={look.ink}
        style={{ flexShrink: 1, fontFamily: fonts.semibold, fontSize: size === 'lg' ? 16 : 15 }}
      >
        {title}
      </T>
    </Pressable>
  )
}
