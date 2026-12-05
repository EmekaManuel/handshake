import { View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { radius, useTheme } from '@/theme'

const STEPS = ['Agreed', 'Locked', 'Watching', 'Released']

/** `step` is the current one: 0 Agreed, 1 Locked, 2 Watching, 3 Released, 4 all done. */
export function TradeProgress({ step }: { step: number }) {
  const { c } = useTheme()
  return (
    <View
      accessibilityLabel={`Trade progress: ${STEPS[Math.min(step, 3)]}${step > 3 ? ', done' : ''}`}
      accessible
      style={{ flexDirection: 'row' }}
    >
      {STEPS.map((name, i) => {
        const done = i < step
        const current = i === step
        return (
          <View key={name} style={{ alignItems: 'center', flex: 1, gap: 6 }}>
            {i > 0 ? (
              <View
                style={{
                  backgroundColor: done || current ? c.brand : c['line-strong'],
                  borderRadius: 2,
                  height: 2,
                  left: '-50%',
                  marginHorizontal: 16,
                  position: 'absolute',
                  right: '50%',
                  top: 11,
                }}
              />
            ) : null}
            <View
              style={{
                alignItems: 'center',
                backgroundColor: done ? c.brand : c.surface,
                borderColor: done || current ? c.brand : c['line-strong'],
                borderRadius: radius.pill,
                borderWidth: 2,
                height: 24,
                justifyContent: 'center',
                width: 24,
              }}
            >
              {done ? <Icon color="on-brand" name="check" size={14} /> : null}
              {current ? <View style={{ backgroundColor: c.brand, borderRadius: 5, height: 10, width: 10 }} /> : null}
            </View>
            <T color={done || current ? 'ink' : 'ink-muted'} v="caption">
              {name}
            </T>
          </View>
        )
      })}
    </View>
  )
}
