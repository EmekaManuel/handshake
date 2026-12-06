import { Linking, Pressable } from 'react-native'
import { T } from '@/components/ds/text'

const COINGECKO_URL = 'https://www.coingecko.com/?utm_source=handshake&utm_medium=referral'

/** Required beneath CoinGecko data on every screen that shows it. */
export function Attribution({ center }: { center?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => void Linking.openURL(COINGECKO_URL)}
      style={{ alignSelf: center ? 'center' : 'flex-start', paddingVertical: 2 }}
    >
      <T color="ink-muted" v="caption">
        Data provided by{' '}
        <T color="ink-muted" style={{ textDecorationLine: 'underline' }} v="caption">
          CoinGecko
        </T>
      </T>
    </Pressable>
  )
}
