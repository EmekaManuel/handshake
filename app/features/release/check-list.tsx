import { View } from 'react-native'
import { Card } from '@/components/ds/card'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { space } from '@/theme'
import { Check } from './release-qr'

const looks = {
  passed: { icon: 'check', color: 'brand-ink', said: 'passed' },
  failed: { icon: 'x', color: 'alarm-ink', said: 'failed' },
  unchecked: { icon: 'help', color: 'ink-muted', said: 'not checked' },
} as const

/** Every rule of the release protocol, so a refusal says which one it was. */
export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <Card>
      {checks.map((check) => {
        const look = looks[check.state]
        return (
          <View
            accessibilityLabel={`${check.label}: ${look.said}. ${check.problem ?? ''}`}
            accessible
            key={check.id}
            style={{ flexDirection: 'row', gap: space[3] }}
          >
            <View style={{ paddingTop: 1 }}>
              <Icon color={look.color} name={look.icon} size={20} />
            </View>
            <View style={{ flex: 1 }}>
              <T color={check.state === 'unchecked' ? 'ink-muted' : 'ink'}>{check.label}</T>
              {check.problem ? (
                <T color="alarm-ink" v="body-sm">
                  {check.problem}
                </T>
              ) : null}
            </View>
          </View>
        )
      })}
    </Card>
  )
}
