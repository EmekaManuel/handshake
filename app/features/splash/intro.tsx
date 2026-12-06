// The cold-start animation (design/components/SplashScreen): the two squares of the mark pull apart,
// snap together, the wordmark rises, and the mark flies into the app bar as Home is revealed. With no
// wallet there is a welcome hero instead: the ground shrinks into it and the mark grows into its mark.
import * as Haptics from 'expo-haptics'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Rect } from 'react-native-svg'
import { HeroOpen } from '@/features/splash/hero-mark'
import { T } from '@/components/ds/text'
import { fonts, useTheme } from '@/theme'
import { ViewRef, splash, useSplashPlaying } from './splash-state'

const SIZE = 72
const UNIT = SIZE / 24
const FLY_AT = 1200
const FLY_MS = 350
const HERO_RADIUS = 28

export function Intro({ skip }: { skip: boolean }) {
  const playing = useSplashPlaying()
  // Opened from a watchdog alarm: straight to the alarm.
  useEffect(() => {
    if (!skip) return
    splash.finish()
    void SplashScreen.hideAsync()
  }, [skip])
  return playing && !skip ? <Animation /> : null
}

function Animation() {
  const { c } = useTheme()
  const still = useReducedMotion()
  const root = useRef<ViewRef>(null)
  const [started, setStarted] = useState(false)

  const apart = useSharedValue(0)
  const ring = useSharedValue(0)
  const word = useSharedValue(still ? 1 : 0)
  const fly = useSharedValue(0)
  const fade = useSharedValue(0)
  const dx = useSharedValue(0)
  const dy = useSharedValue(0)
  const shrink = useSharedValue(1)
  const flies = useSharedValue(false)
  const intoHero = useSharedValue(false)
  // How far the ground's bottom edge travels up to become the hero.
  const lift = useSharedValue(0)

  useEffect(() => {
    if (!started) return
    const timers: ReturnType<typeof setTimeout>[] = []
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms))

    if (still) {
      // Reanimated would skip this under reduced motion; a short cross-fade is the reduced version.
      fade.set(withDelay(600, withTiming(1, { duration: 200, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never))
      at(800, splash.finish)
    } else {
      apart.set(
        withDelay(
          160,
          withSequence(
            withTiming(1, { duration: 290, easing: Easing.out(Easing.cubic) }),
            withSpring(0, { duration: 380, dampingRatio: 0.55 }),
          ),
        ),
      )
      ring.set(withDelay(700, withTiming(1, { duration: 420, easing: Easing.out(Easing.ease) })))
      word.set(withDelay(700, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })))
      at(520, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
      at(FLY_AT, () => {
        const hero = splash.hero()
        const target = hero?.mark ?? splash.target()
        const go = () => {
          fly.set(withTiming(1, { duration: FLY_MS, easing: Easing.inOut(Easing.cubic) }))
        }
        // Fly to wherever the app bar logo really is; with no logo on screen, just fade.
        if (!target || !root.current) return go()
        root.current.measureInWindow((rx, ry, rw, rh) =>
          target.measureInWindow((x, y, width, height) => {
            if (width <= 0) return go()
            dx.set(x + width / 2 - (rx + rw / 2))
            dy.set(y + height / 2 - (ry + rh / 2))
            shrink.set(width / SIZE)
            flies.set(true)
            if (!hero) return go()
            hero.ground.measureInWindow((_x, top, _w, tall) => {
              if (tall > 0) {
                lift.set(Math.max(0, ry + rh - (top + tall)))
                intoHero.set(true)
              }
              go()
            })
          }),
        )
      })
      at(FLY_AT + FLY_MS + 50, splash.finish)
    }
    return () => timers.forEach(clearTimeout)
  }, [started, still, apart, ring, word, fly, fade, dx, dy, shrink, flies, intoHero, lift])

  const whole = useAnimatedStyle(() => ({ opacity: 1 - fade.value }))
  const ground = useAnimatedStyle(() =>
    intoHero.value
      ? {
          borderBottomLeftRadius: HERO_RADIUS * fly.value,
          borderBottomRightRadius: HERO_RADIUS * fly.value,
          bottom: lift.value * fly.value,
          opacity: 1,
        }
      : { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, bottom: 0, opacity: 1 - fly.value },
  )
  const mark = useAnimatedStyle(() => ({
    opacity: flies.value ? 1 : 1 - fly.value,
    transform: [
      { translateX: dx.value * fly.value },
      { translateY: dy.value * fly.value },
      { scale: 1 + (shrink.value - 1) * fly.value },
    ],
  }))
  const filled = useAnimatedStyle(() => ({
    transform: [
      { translateX: -2 * UNIT * apart.value },
      { translateY: 2 * UNIT * apart.value },
      { scale: 1 - 0.06 * apart.value },
    ],
  }))
  const open = useAnimatedStyle(() => ({
    transform: [
      { translateX: 2.6 * UNIT * apart.value },
      { translateY: -2.6 * UNIT * apart.value },
      { scale: 1 - 0.12 * apart.value },
    ],
  }))
  // Into the app bar the mark takes the theme's colours; into the hero it keeps its own.
  const landed = useAnimatedStyle(() => ({ opacity: flies.value && !intoHero.value ? fly.value : 0 }))
  // The hero's open square has a finer outline, so one fades into the other.
  const thick = useAnimatedStyle(() => ({ opacity: intoHero.value ? 1 - fly.value : 1 }))
  const thin = useAnimatedStyle(() => ({ opacity: intoHero.value ? fly.value : 0 }))
  const lock = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : ring.value < 0.1 ? ring.value * 8 : 0.8 * (1 - (ring.value - 0.1) / 0.9),
    transform: [{ scale: 0.6 + 1.1 * ring.value }],
  }))
  const name = useAnimatedStyle(() => ({
    opacity: word.value * Math.max(0, 1 - fly.value * 2),
    transform: [{ translateY: 8 * (1 - word.value) - 4 * fly.value }],
  }))

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // The system splash goes only once this identical first frame is on screen.
      onLayout={() => void SplashScreen.hideAsync().finally(() => setStarted(true))}
      style={[StyleSheet.absoluteFill, { zIndex: 10 }, whole]}
    >
      <View collapsable={false} ref={root} style={styles.centre}>
        <Animated.View style={[styles.ground, { backgroundColor: c.brand }, ground]} />
        <Animated.View style={[styles.wordmark, name]}>
          <T
            center
            color="on-brand"
            style={{ fontFamily: fonts.bold, fontSize: 30, letterSpacing: -0.6, lineHeight: 36 }}
          >
            Handshake
          </T>
        </Animated.View>
        <Animated.View style={[{ height: SIZE, width: SIZE }, mark]}>
          <Animated.View style={[styles.layer, { transformOrigin: `${8 * UNIT}px ${13.5 * UNIT}px` }, filled]}>
            <Filled color={c['on-brand']} />
            <Animated.View style={[styles.layer, landed]}>
              <Filled color={c.brand} />
            </Animated.View>
          </Animated.View>
          <Animated.View style={[styles.layer, { transformOrigin: `${15.25 * UNIT}px ${9.75 * UNIT}px` }, open]}>
            <Animated.View style={[styles.layer, thick]}>
              <Open color={c['on-brand']} />
            </Animated.View>
            <Animated.View style={[styles.layer, thin]}>
              <HeroOpen color={c['on-brand']} size={SIZE} />
            </Animated.View>
            <Animated.View style={[styles.layer, landed]}>
              <Open color={c.ink} />
            </Animated.View>
          </Animated.View>
          <Animated.View
            style={[
              {
                borderColor: c['on-brand'],
                borderRadius: 4 * UNIT,
                borderWidth: 0.6 * UNIT,
                height: 8 * UNIT,
                left: (11.9 - 4) * UNIT,
                position: 'absolute',
                top: (11.4 - 4) * UNIT,
                width: 8 * UNIT,
              },
              lock,
            ]}
          />
        </Animated.View>
      </View>
    </Animated.View>
  )
}

const Filled = ({ color }: { color: string }) => (
  <Svg height={SIZE} viewBox="0 0 24 24" width={SIZE}>
    <Rect fill={color} height={13} rx={4} width={13} x={1.5} y={7} />
  </Svg>
)

const Open = ({ color }: { color: string }) => (
  <Svg height={SIZE} viewBox="0 0 24 24" width={SIZE}>
    <Rect fill="none" height={12} rx={3.5} stroke={color} strokeWidth={2.25} width={12} x={9.25} y={3.75} />
  </Svg>
)

const styles = StyleSheet.create({
  centre: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  ground: { left: 0, position: 'absolute', right: 0, top: 0 },
  layer: { height: SIZE, left: 0, position: 'absolute', top: 0, width: SIZE },
  wordmark: { left: 0, marginTop: 56, position: 'absolute', right: 0, top: '50%' },
})
