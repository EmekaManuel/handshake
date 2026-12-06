import Clipboard from '@react-native-clipboard/clipboard'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'
import { short } from '@/utils/format'

/** Any wallet or mint: shortened to 4…4, with copy. `full` shows every character, for your own wallet. */
export function AddressChip({ address, label, full }: { address: string; label?: string; full?: boolean }) {
  const { c } = useTheme()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1400)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
      {label ? (
        <T color="ink-muted" v="caption">
          {label}
        </T>
      ) : null}
      <T accessibilityLabel={address} selectable={full} style={full ? { flex: 1 } : undefined} v="mono">
        {full ? address : short(address)}
      </T>
      <Pressable
        accessibilityLabel={copied ? 'Copied' : `Copy ${label ?? 'address'}`}
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => {
          Clipboard.setString(address)
          setCopied(true)
        }}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: pressed ? c['surface-sunken'] : 'transparent',
          borderRadius: radius.sm,
          height: 32,
          justifyContent: 'center',
          marginVertical: -6,
          width: 32,
        })}
      >
        <Icon color="ink-muted" name={copied ? 'check' : 'copy'} size={16} />
      </Pressable>
    </View>
  )
}
