import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useEffect } from 'react'
import { Vibration } from 'react-native'
import { useAppActive } from '@/utils/use-app-active'
import { VIBRATION } from './notifications'

/** Loops the alarm sound and vibration for as long as `ringing` holds and the app is in front. */
export function useRinger(ringing: boolean) {
  const appActive = useAppActive()
  useEffect(() => {
    if (!ringing || !appActive) return
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' })
    const player = createAudioPlayer(require('@/assets/sounds/handshake_alarm.wav'))
    player.loop = true
    player.play()
    Vibration.vibrate([...VIBRATION, 700], true)
    return () => {
      Vibration.cancel()
      player.pause()
      player.remove()
    }
  }, [ringing, appActive])
}
