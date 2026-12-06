import { ReactNode, useState } from 'react'
import { TextInput, TextInputProps, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { control, fonts, radius, space, useTheme } from '@/theme'
import { short } from '@/utils/format'

export function TextField({
  label,
  helper,
  error,
  suffix,
  suffixAccessory,
  mono,
  shortenAddress,
  ...input
}: TextInputProps & {
  label: string
  helper?: string
  error?: string
  suffix?: string
  /** Sits after the suffix, e.g. a small info button. */
  suffixAccessory?: ReactNode
  mono?: boolean
  shortenAddress?: boolean
}) {
  const { c } = useTheme()
  const [focused, setFocused] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c.surface,
          borderColor: error ? c['alarm-ink'] : focused ? c.focus : c['line-strong'],
          borderRadius: radius.md,
          borderWidth: 1,
          boxShadow: focused ? `0px 0px 0px 3px ${c['focus-soft']}` : undefined,
          flexDirection: 'row',
          gap: space[2],
          minHeight: control.lg,
          paddingHorizontal: space[4],
        }}
      >
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={c['ink-muted']}
          {...input}
          onBlur={() => setFocused(false)}
          onFocus={() => setFocused(true)}
          selectionColor={c.focus}
          value={shortenAddress && input.value && !focused ? short(input.value) : input.value}
          style={{
            color: c.ink,
            flex: 1,
            fontFamily: mono ? fonts.mono : fonts.regular,
            fontSize: mono ? 13 : 17,
            fontVariant: ['tabular-nums'],
            padding: 0,
          }}
        />
        {suffix ? (
          <T color="ink-muted" style={{ fontFamily: fonts.semibold, fontSize: 15 }} v="body-sm">
            {suffix}
          </T>
        ) : null}
        {suffixAccessory ? <View style={{ alignSelf: 'center' }}>{suffixAccessory}</View> : null}
      </View>
      {error ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[1] }}>
          <Icon color="alarm-ink" name="alert" size={14} />
          <T color="alarm-ink" style={{ flex: 1 }} v="body-sm">
            {error}
          </T>
        </View>
      ) : helper ? (
        <T color="ink-muted" v="body-sm">
          {helper}
        </T>
      ) : null}
    </View>
  )
}
