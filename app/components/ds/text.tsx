import { Text, TextProps } from 'react-native'
import { ColorName, TypeName, type, useTheme } from '@/theme'

export type TProps = TextProps & {
  v?: TypeName
  color?: ColorName
  center?: boolean
}

/** Text in the design's type scale. Numbers are always tabular, so live values don't jitter. */
export function T({ v = 'body', color = 'ink', center, style, ...rest }: TProps) {
  const { c } = useTheme()
  return (
    <Text
      {...rest}
      style={[type[v], { color: c[color], fontVariant: ['tabular-nums'] }, center && { textAlign: 'center' }, style]}
    />
  )
}
