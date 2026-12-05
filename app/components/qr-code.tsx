import { View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

/** A QR code on a white quiet zone, so cameras can read it in any theme. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  return (
    <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12 }}>
      <QRCode size={size} value={value} />
    </View>
  )
}
