import { PropsWithChildren } from 'react'
import { ActivityIndicator, View, ViewStyle } from 'react-native'
import { Button } from '@/components/ds/button'
import { Disclosure } from '@/components/ds/disclosure'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'
import { errorDetails, formatError } from '@/utils/format-error'
import { Tone, toneColors } from './tone'

export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const { c, shadow } = useTheme()
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderColor: c.line,
          borderRadius: radius.lg,
          borderWidth: 1,
          boxShadow: shadow.card,
          gap: space[3],
          padding: space[4],
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** A short message on a toned ground, with an icon so it doesn't depend on colour. */
export function Note({ tone, icon = 'alert', children }: PropsWithChildren<{ tone: Tone; icon?: IconName }>) {
  const { c } = useTheme()
  const look = toneColors(tone)
  return (
    <View
      style={{
        backgroundColor: c[look.soft],
        borderRadius: radius.md,
        flexDirection: 'row',
        gap: space[2],
        padding: space[3],
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon color={look.ink} name={icon} size={18} />
      </View>
      <T color={look.ink} style={{ flex: 1 }} v="body-sm">
        {children}
      </T>
    </View>
  )
}

export function Loading({ label }: { label: string }) {
  const { c } = useTheme()
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], padding: space[3] }}>
      <ActivityIndicator color={c['ink-muted']} />
      <T color="ink-muted" style={{ flex: 1 }} v="body-sm">
        {label}
      </T>
    </View>
  )
}

export function Problem({ error, message, onRetry }: { error?: unknown; message?: string; onRetry?: () => void }) {
  const details = errorDetails(error)
  return (
    <View style={{ gap: space[2] }}>
      <Note tone="alarm">{formatError(error, message)}</Note>
      {onRetry ? <Button icon="refresh" onPress={onRetry} size="md" title="Retry" variant="secondary" /> : null}
      {details ? <Disclosure label="Details">{details}</Disclosure> : null}
    </View>
  )
}

/** The round initials mark for a wallet: the first two characters of its address. */
export function Avatar({ address }: { address: string }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: c.ink,
        borderRadius: radius.pill,
        height: 40,
        justifyContent: 'center',
        width: 40,
      }}
    >
      <T color="bg" v="mono">
        {address.slice(0, 2).toUpperCase()}
      </T>
    </View>
  )
}
