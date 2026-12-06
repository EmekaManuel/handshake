import { useState } from 'react'
import { Pressable } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { Sheet } from '@/components/ds/sheet'
import { T } from '@/components/ds/text'
import { control, useTheme } from '@/theme'

/** A small "i" that explains the test coin on tap, so the screen can keep its real name. */
export function TestMoneyInfo({ symbol }: { symbol: string }) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Pressable
        accessibilityHint="Explains this coin"
        accessibilityLabel={`What is ${symbol}?`}
        accessibilityRole="button"
        hitSlop={(control.md - 20) / 2}
        onPress={() => setOpen(true)}
      >
        <Icon color="ink-muted" name="help" size={18} />
      </Pressable>
      <Sheet onClose={() => setOpen(false)} title={`What is ${symbol}?`} visible={open}>
        <T>
          {symbol} is test money on Solana’s practice network. It has no real value, so you can try Handshake without risking anything.
        </T>
        <T color="ink-muted" v="body-sm">
          CoinGecko still prices and watches the real coin you pick, so the rates, risk checks and alarms you see are real.
        </T>
      </Sheet>
    </>
  )
}
