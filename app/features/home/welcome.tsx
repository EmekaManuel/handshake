// Home before a wallet is connected (design/components/WelcomeScreen): a seal-green hero that carries on
// from the opening animation, how it works, then Connect wallet.
import { useQuery } from '@tanstack/react-query'
import { useIsFocused, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { PropsWithChildren, useEffect, useState } from 'react'
import { ScrollView, View, ViewStyle, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Rect } from 'react-native-svg'
import { Attribution } from '@/components/ds/attribution'
import { Button } from '@/components/ds/button'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { NotificationsOff } from '@/features/alarm/permission'
import { HeroFilled, HeroOpen } from '@/features/splash/hero-mark'
import { setHeroGround, setHeroMark, useSplashPlaying } from '@/features/splash/splash-state'
import { fonts, radius, space, useTheme } from '@/theme'
import { Quote, apiGet } from '@/utils/api'
import { naira } from '@/utils/format'
import { USDT_MINT } from '@/utils/mints'

const MARK = 140
const SHORT_SCREEN = 700
/** The width the art is drawn for. On wider screens it stays this wide, so the chips keep touching the mark. */
const ART_WIDTH = 390

const STEPS: { icon: IconName; title: string; line: string }[] = [
  { icon: 'lock', title: 'Lock', line: 'Coins go into escrow before you leave home.' },
  { icon: 'bell', title: 'Watch', line: 'CoinGecko guards the coin, rate and buyer.' },
  { icon: 'scan', title: 'Release', line: 'Scan the buyer’s code to hand over.' },
]

/** The order things fade up in when the splash hands over. */
const RISE = { chips: 0, copy: 1, steps: 2, bar: 3 }

export function Welcome() {
  const router = useRouter()
  const { c, scheme } = useTheme()
  const insets = useSafeAreaInsets()
  const focused = useIsFocused()
  const playing = useSplashPlaying()
  // Only a cold start fades things in. After a disconnect the screen is simply there.
  const [fromSplash] = useState(playing)
  const rise = { run: !playing, from: fromSplash }
  const rate = useTodaysRate()

  return (
    <View style={{ backgroundColor: c.bg, flex: 1 }}>
      {/* The hero runs behind the status bar, so its icons take the hero's text colour. */}
      {focused ? <StatusBar style={scheme === 'dark' ? 'dark' : 'light'} /> : null}
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: space[2] }} style={{ flex: 1 }}>
        <View
          collapsable={false}
          ref={setHeroGround}
          style={{
            backgroundColor: c.brand,
            borderBottomLeftRadius: 28,
            borderBottomRightRadius: 28,
            overflow: 'hidden',
            paddingBottom: space[6],
            paddingTop: insets.top,
          }}
        >
          <Bar />
          <Art rate={rate} rise={rise} />
          <Rise {...rise} order={RISE.copy} style={{ gap: space[2], paddingHorizontal: space[6] }}>
            <T
              accessibilityRole="header"
              color="on-brand"
              style={{ fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.8, lineHeight: 36 }}
            >
              Trade crypto for cash, face to face.
            </T>
            <T color="on-brand" style={{ opacity: 0.88 }}>
              Your coins lock before you meet. We watch the deal until you shake hands.
            </T>
          </Rise>
        </View>
        <Rise {...rise} order={RISE.steps} style={{ gap: space[4], paddingHorizontal: space[4], paddingTop: space[6] }}>
          <NotificationsOff />
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            {STEPS.map((step) => (
              <Step key={step.title} {...step} />
            ))}
          </View>
          {rate === null ? null : <Attribution center />}
        </Rise>
      </ScrollView>
      <Rise
        {...rise}
        order={RISE.bar}
        style={{
          backgroundColor: c.surface,
          borderTopColor: c.line,
          borderTopWidth: 1,
          gap: space[2],
          paddingBottom: space[3] + insets.bottom,
          paddingHorizontal: space[4],
          paddingTop: space[3],
        }}
      >
        <AccountFeatureConnect />
        <Button
          icon="shieldCheck"
          onPress={() => router.push('/new-trade')}
          size="md"
          title="Check a token first"
          variant="ghost"
        />
        <T center color="ink-muted" v="caption">
          Devnet test funds included · no real money
        </T>
      </Rise>
    </View>
  )
}

/** CoinGecko's naira rate for one USDT. Null until it is known: the chip never shows a made-up figure. */
function useTodaysRate(): number | null {
  const quote = useQuery({
    queryKey: ['welcome-rate'],
    queryFn: ({ signal }) => apiGet<Quote>(`/api/quote?ref=${USDT_MINT}&amount=1`, signal),
    staleTime: 60_000,
    retry: 1,
  })
  return quote.data?.ngnPerToken ?? null
}

function Rise({
  run,
  from,
  order,
  style,
  children,
}: PropsWithChildren<{ run: boolean; from: boolean; order: number; style?: ViewStyle }>) {
  const shown = useSharedValue(from ? 0 : 1)
  useEffect(() => {
    if (run && from)
      shown.set(withDelay(order * 60, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })))
  }, [run, from, order, shown])
  const animated = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: 8 * (1 - shown.value) }],
  }))
  return <Animated.View style={[style, animated]}>{children}</Animated.View>
}

function Bar() {
  const { c } = useTheme()
  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        height: 56,
        justifyContent: 'space-between',
        paddingHorizontal: space[4],
      }}
    >
      <View
        accessibilityLabel="Handshake"
        accessible
        style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}
      >
        <Svg height={22} viewBox="0 0 24 24" width={22}>
          <Rect fill={c['on-brand']} height={13} rx={4} width={13} x={1.5} y={7} />
          <Rect
            fill="none"
            height={12}
            rx={3.5}
            stroke={c['on-brand']}
            strokeWidth={2.25}
            width={12}
            x={9.25}
            y={3.75}
          />
        </Svg>
        <T color="on-brand" style={{ fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.36 }}>
          Handshake
        </T>
      </View>
      <View
        style={{
          alignItems: 'center',
          borderColor: c['on-brand'],
          borderRadius: radius.pill,
          borderWidth: 1,
          flexDirection: 'row',
          gap: 6,
          minHeight: 26,
          paddingHorizontal: 10,
        }}
      >
        <View style={{ backgroundColor: c['on-brand'], borderRadius: 3, height: 6, width: 6 }} />
        <T color="on-brand" style={{ fontFamily: fonts.semibold }} v="caption">
          Devnet
        </T>
      </View>
    </View>
  )
}

/** The mark, large, with the app's three checks floating around it. Decoration: it says nothing new. */
function Art({ rate, rise }: { rate: number | null; rise: { run: boolean; from: boolean } }) {
  const { c } = useTheme()
  const { height } = useWindowDimensions()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ alignSelf: 'center', height: 272, maxWidth: ART_WIDTH, width: '100%' }}
    >
      <View
        collapsable={false}
        ref={setHeroMark}
        style={{ height: MARK, left: '50%', marginLeft: -MARK / 2, position: 'absolute', top: 52, width: MARK }}
      >
        <HeroFilled color={c['on-brand']} size={MARK} />
        <View style={{ position: 'absolute' }}>
          <HeroOpen color={c['on-brand']} size={MARK} />
        </View>
      </View>
      <Rise {...rise} order={RISE.chips} style={{ bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }}>
        <Chip style={{ left: space[4], top: 56 }}>
          <Icon color="brand-ink" name="shieldCheck" size={16} />
          <ChipText>Real USDT</ChipText>
        </Chip>
        <Chip style={{ right: space[4], top: 128 }}>
          <Icon color="brand-ink" name="check" size={16} />
          <ChipText>{rate === null ? 'Fair rate' : `Fair rate · ${naira(rate)}`}</ChipText>
        </Chip>
        {height < SHORT_SCREEN ? null : (
          <Chip style={{ left: 40, top: 208 }}>
            <LiveDot />
            <ChipText>Watching · all clear</ChipText>
          </Chip>
        )}
      </Rise>
    </View>
  )
}

function Chip({ style, children }: PropsWithChildren<{ style: ViewStyle }>) {
  const { c, shadow } = useTheme()
  return (
    <View
      style={[
        {
          alignItems: 'center',
          backgroundColor: c.surface,
          borderRadius: radius.pill,
          boxShadow: shadow.sheet,
          flexDirection: 'row',
          gap: 6,
          minHeight: 34,
          paddingLeft: 10,
          paddingRight: space[3],
          position: 'absolute',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

const ChipText = ({ children }: { children: string }) => (
  <T style={{ fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 }}>{children}</T>
)

function LiveDot() {
  const { c } = useTheme()
  const still = useReducedMotion()
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (still) {
      opacity.set(1)
      return
    }
    opacity.set(withRepeat(withTiming(0.3, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true))
    return () => cancelAnimation(opacity)
  }, [still, opacity])
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      style={[{ backgroundColor: c.brand, borderRadius: 4, height: 8, marginHorizontal: 2, width: 8 }, animated]}
    />
  )
}

function Step({ icon, title, line }: { icon: IconName; title: string; line: string }) {
  const { c } = useTheme()
  return (
    <View style={{ flex: 1, gap: space[2] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: c['brand-soft'],
            borderRadius: radius.md,
            height: 32,
            justifyContent: 'center',
            width: 32,
          }}
        >
          <Icon color="brand-ink" name={icon} size={18} />
        </View>
        <T style={{ flexShrink: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 }}>{title}</T>
      </View>
      <T color="ink-muted" v="caption">
        {line}
      </T>
    </View>
  )
}
