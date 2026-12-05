import { View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { palette, radius, space, useTheme } from '@/theme'

/** Dark modules on a white quiet zone in both themes, so cameras can always read the code. */
export function QrCode({ value, size = 208 }: { value: string; size?: number }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        alignSelf: 'center',
        backgroundColor: c['qr-paper'],
        borderColor: c.line,
        borderRadius: radius.lg,
        borderWidth: 1,
        padding: space[3],
      }}
    >
      <QRCode backgroundColor={palette.light['qr-paper']} color={palette.light['qr-ink']} size={size} value={value} />
    </View>
  )
}
