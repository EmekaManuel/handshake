import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useIsFocused, useRouter } from 'expo-router'
import { type ComponentRef, useRef, useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { Button } from '@/components/ds/button'
import { FullScreen } from '@/components/ds/full-screen'
import { Icon, type IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'

const GUIDE_KEY = 'handshake:first-run-guide'
const queryKey = [GUIDE_KEY]

const steps: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'lock',
    title: 'Lock your crypto before you meet.',
    body: 'Your coins stay locked safely until you send them or the trade ends.',
  },
  {
    icon: 'bell',
    title: 'We watch the price while you travel.',
    body: 'If we spot trouble, an alarm tells you to pause and check the deal.',
  },
  {
    icon: 'scan',
    title: 'Send the coins only when you’re paid.',
    body: 'Count the cash, then scan the buyer’s code. Confirm in your wallet.',
  },
]

/** Show after the welcome screen, when a wallet first connects. */
export function FirstRunGuide() {
  const client = useQueryClient()
  const focused = useIsFocused()
  const seen = useQuery({
    queryKey,
    queryFn: async () => (await AsyncStorage.getItem(GUIDE_KEY)) === 'seen',
    staleTime: Infinity,
  })

  if (!focused || seen.data !== false) return null
  return (
    <Guide
      onClose={() => {
        client.setQueryData(queryKey, true)
        void AsyncStorage.setItem(GUIDE_KEY, 'seen').catch((error: unknown) => console.warn('guide state', error))
      }}
    />
  )
}

export function Guide({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { c } = useTheme()
  const { width } = useWindowDimensions()
  const pageWidth = width - space[4] * 2
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const [step, setStep] = useState(0)
  const last = step === steps.length - 1

  function go(index: number) {
    scroll.current?.scrollTo({ x: index * pageWidth, animated: false })
    setStep(index)
  }

  return (
    <FullScreen
      actions={
        <>
          {last ? (
            <Button
              icon="users"
              onPress={() => {
                onClose()
                router.push('/practice')
              }}
              title="Try a practice trade"
            />
          ) : (
            <Button icon="arrowRight" onPress={() => go(step + 1)} title="Next" />
          )}
          {step > 0 ? <Button onPress={() => go(step - 1)} size="md" title="Previous" variant="ghost" /> : null}
          <Button onPress={onClose} size="md" title={last ? 'Done' : 'Skip'} variant="ghost" />
        </>
      }
      onClose={onClose}
      title="How Handshake works"
      visible
    >
      <ScrollView
        horizontal
        onMomentumScrollEnd={(event) =>
          setStep(Math.max(0, Math.min(steps.length - 1, Math.round(event.nativeEvent.contentOffset.x / pageWidth))))
        }
        pagingEnabled
        ref={scroll}
        showsHorizontalScrollIndicator={false}
        style={{ width: pageWidth }}
      >
        {steps.map(({ icon, title, body }, index) => (
          <View
            accessibilityElementsHidden={index !== step}
            importantForAccessibility={index === step ? 'auto' : 'no-hide-descendants'}
            key={title}
            style={{ alignItems: 'center', gap: space[4], padding: space[4], width: pageWidth }}
          >
            <View
              style={{
                alignItems: 'center',
                backgroundColor: c['brand-soft'],
                borderRadius: radius.xl,
                height: 144,
                justifyContent: 'center',
                width: 144,
              }}
            >
              <Icon color="brand-ink" name={icon} size={64} />
            </View>
            <T center color="ink-muted" v="label">
              Step {index + 1} of {steps.length}
            </T>
            <T accessibilityRole="header" center v="title">
              {title}
            </T>
            <T center color="ink-muted">
              {body}
            </T>
          </View>
        ))}
      </ScrollView>
    </FullScreen>
  )
}
