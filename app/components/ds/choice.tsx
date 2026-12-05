import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { control, fonts, radius, space, useTheme } from '@/theme'

/** A small set of either/or choices. The selected one carries a tick as well as the colour. */
export function Choices<V extends string | number>({
  options,
  value,
  onChange,
  mono,
}: {
  options: { value: V; label: string }[]
  value: V
  onChange: (value: V) => void
  mono?: boolean
}) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={option.value}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: selected ? c['brand-soft'] : pressed ? c['surface-sunken'] : c.surface,
              borderColor: selected ? c.brand : c['line-strong'],
              borderRadius: radius.md,
              borderWidth: 1,
              flexDirection: 'row',
              gap: space[1],
              minHeight: control.md,
              paddingHorizontal: space[3],
            })}
          >
            {selected ? <Icon color="brand-ink" name="check" size={16} /> : null}
            <T
              color={selected ? 'brand-ink' : 'ink'}
              style={mono ? undefined : { fontFamily: fonts.semibold }}
              v={mono ? 'mono' : 'body-sm'}
            >
              {option.label}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}
