import { Linking, Pressable, Text } from 'react-native'

const COINGECKO_URL = 'https://www.coingecko.com/?utm_source=handshake&utm_medium=referral'

/** Required on every screen that shows CoinGecko data ("Data from CoinGecko", linked). */
export function CoingeckoAttribution() {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(COINGECKO_URL)}
      style={{ alignSelf: 'center', paddingVertical: 12 }}
    >
      <Text style={{ color: '#5f6368', fontSize: 12, textDecorationLine: 'underline' }}>Data from CoinGecko</Text>
    </Pressable>
  )
}
