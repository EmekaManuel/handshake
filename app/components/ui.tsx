import { PropsWithChildren } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

export const colors = {
  blue: '#2196f3',
  green: '#1b6b30',
  red: '#b3261e',
  amber: '#8a5a00',
  grey: '#5f6368',
}

export const inputStyle = {
  backgroundColor: '#fff',
  borderColor: '#b0b0b0',
  borderRadius: 4,
  borderWidth: 1,
  padding: 10,
} as const

export function Card({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View
      style={{ backgroundColor: '#fff', borderColor: '#d1d1d1', borderRadius: 6, borderWidth: 1, gap: 6, padding: 12 }}
    >
      <Text style={{ color: colors.grey, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>{title}</Text>
      {children}
    </View>
  )
}

export function PrimaryButton({
  title,
  onPress,
  disabled,
  busy,
  tone = 'blue',
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  tone?: 'blue' | 'red'
}) {
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: off ? '#c8c8c8' : colors[tone],
        borderRadius: 4,
        flexDirection: 'row',
        gap: 8,
        justifyContent: 'center',
        padding: 14,
      }}
    >
      {busy ? <ActivityIndicator color="#6b6b6b" /> : null}
      <Text style={{ color: off ? '#6b6b6b' : '#fff', fontWeight: '700', textTransform: 'uppercase' }}>{title}</Text>
    </Pressable>
  )
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        backgroundColor: selected ? colors.blue : '#fff',
        borderColor: colors.blue,
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 6,
      }}
    >
      <Text style={{ color: selected ? '#fff' : colors.blue, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  )
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress}>
      <Text style={{ color: colors.blue, textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  )
}

export function Loading({ label }: { label: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, padding: 12 }}>
      <ActivityIndicator />
      <Text style={{ color: colors.grey }}>{label}</Text>
    </View>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <View style={{ backgroundColor: '#fce8e6', borderRadius: 6, padding: 12 }}>
      <Text style={{ color: colors.red }}>{message}</Text>
    </View>
  )
}
