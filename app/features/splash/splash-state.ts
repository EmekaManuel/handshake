// Shared between the opening animation and the app bar it hands the mark to.
import { ComponentRef, useSyncExternalStore } from 'react'
import type { View } from 'react-native'

export type ViewRef = ComponentRef<typeof View>

let playing = true
let target: ViewRef | null = null
const listeners = new Set<() => void>()

/** The app bar logo's mark, so the animation can measure where to fly. */
export function setSplashTarget(view: ViewRef | null) {
  if (view) target = view
}

export const splash = {
  target: () => target,
  finish: () => {
    if (!playing) return
    playing = false
    listeners.forEach((l) => l())
  },
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** True until the cold-start animation has handed over. It only ever happens once per launch. */
export const useSplashPlaying = () => useSyncExternalStore(subscribe, () => playing)
