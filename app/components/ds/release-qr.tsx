import { View } from 'react-native'
import { QrCode } from '@/components/qr-code'
import { AddressChip } from '@/components/ds/address-chip'
import { Card } from '@/components/ds/card'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { space } from '@/theme'

/** The buyer's signed release code (design/components/ReleaseQR). */
export function ReleaseQr({ value, countdown, signer }: { value: string; countdown: string; signer: string }) {
  return (
    <Card style={{ alignItems: 'center' }}>
      <View style={{ gap: space[1] }}>
        <T center v="headline">
          Show this to the seller
        </T>
        <T center color="ink-muted" v="body-sm">
          They scan it after counting your cash. Then they send the coins.
        </T>
      </View>
      <QrCode size={256} value={value} />
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[1] }}>
        <Icon color="ink-muted" name="clock" size={16} />
        <T color="ink-muted" v="caption">
          {countdown}
        </T>
      </View>
      <AddressChip address={signer} label="Buyer’s wallet" />
    </Card>
  )
}
