import { PublicKey } from '@solana/web3.js'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { AddressChip } from '@/components/ds/address-chip'
import { Button } from '@/components/ds/button'
import { Sheet } from '@/components/ds/sheet'
import { T } from '@/components/ds/text'
import { AccountFeatureDisconnect } from '@/features/account/account-feature-disconnect'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { fonts, radius, space, useTheme } from '@/theme'
import { short } from '@/utils/format'

/** The connected wallet in the app bar. It opens the wallet sheet: address, accounts, disconnect and tools. */
export function WalletPill({ address }: { address: PublicKey }) {
  const router = useRouter()
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const text = address.toBase58()
  return (
    <>
      <Pressable
        accessibilityLabel={`Wallet ${short(text)}. Open wallet`}
        accessibilityRole="button"
        hitSlop={6}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: pressed ? c['surface-sunken'] : c.surface,
          borderColor: c.line,
          borderRadius: radius.pill,
          borderWidth: 1,
          flexDirection: 'row',
          gap: space[2],
          height: 36,
          paddingLeft: 3,
          paddingRight: space[3],
        })}
      >
        <View
          style={{
            alignItems: 'center',
            backgroundColor: c.ink,
            borderRadius: radius.pill,
            height: 28,
            justifyContent: 'center',
            width: 28,
          }}
        >
          <T color="bg" style={{ fontFamily: fonts.mono, fontSize: 11 }}>
            {text.slice(0, 2).toUpperCase()}
          </T>
        </View>
        <T v="mono">{short(text)}</T>
      </Pressable>
      <Sheet onClose={() => setOpen(false)} title="Your wallet" visible={open}>
        <AddressChip address={text} />
        <AccountSwitcher />
        <Button
          onPress={() => {
            setOpen(false)
            router.push('./settings')
          }}
          size="md"
          title="Settings"
          variant="secondary"
        />
        <AccountFeatureDisconnect />
        <AccountFeatureIndex />
      </Sheet>
    </>
  )
}
