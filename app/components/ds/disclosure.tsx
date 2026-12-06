import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { ColorName, space } from '@/theme'

export function Disclosure({
  label,
  children,
  color = 'ink-muted',
}: {
  label: string
  children: string
  color?: ColorName
}) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ gap: space[1] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: space[1], minHeight: 44 }}
      >
        <Icon color={color} name="help" size={16} />
        <T color={color} v="body-sm">
          {label}
        </T>
      </Pressable>
      {open ? (
        <T color={color} selectable={label === 'Details'} v="body-sm">
          {children}
        </T>
      ) : null}
    </View>
  )
}
