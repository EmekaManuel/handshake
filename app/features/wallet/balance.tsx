import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { QrCode } from '@/components/qr-code'
import { AddressChip } from '@/components/ds/address-chip'
import { Problem } from '@/components/ds/card'
import { Badge } from '@/components/ds/badge'
import { Icon, IconName } from '@/components/ds/icon'
import { Sheet } from '@/components/ds/sheet'
import { T } from '@/components/ds/text'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { TestMoneyInfo } from '@/features/wallet/test-money-info'
import { useBalances, useRefreshChain } from '@/features/escrow/use-trades'
import { fonts, radius, space, useTheme } from '@/theme'
import { apiPost } from '@/utils/api'
import { tokens } from '@/utils/format'

type FaucetResult = { signature: string; confirmed: boolean; sol: number; husdt: number }

export function useFaucet() {
  const refresh = useRefreshChain()
  return useMutation({
    mutationFn: (to: string) => apiPost<FaucetResult>('/api/faucet', { address: to }),
    onSettled: () => void refresh(),
  })
}

/** The devnet balance, with the two things to do about it: get test funds, or receive from a seller. */
export function Balance({ address, faucet }: { address: PublicKey; faucet: ReturnType<typeof useFaucet> }) {
  const text = address.toBase58()
  const balances = useBalances(address)
  const [receiving, setReceiving] = useState(false)
  const data = balances.data
  return (
    <View style={{ gap: space[4] }}>
      <View style={{ gap: space[1] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
          <T color="ink-muted" v="label">
            Your balance
          </T>
          <Badge dot label="Practice money" tone="brand" />
        </View>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
          <T style={{ fontFamily: fonts.bold, fontSize: 36, letterSpacing: -0.9, lineHeight: 40 }}>
            {data ? tokens(data.token) : '—'}
            <T color="ink-muted" style={{ fontFamily: fonts.semibold, fontSize: 18, letterSpacing: 0 }}>
              {` ${TEST_TOKEN_SYMBOL}`}
            </T>
          </T>
          <TestMoneyInfo symbol={TEST_TOKEN_SYMBOL} />
        </View>
        <T color="ink-muted" v="body-sm">
          {data ? `${data.sol.toFixed(3)} SOL for network fees` : balances.isPending ? 'Reading balances…' : null}
        </T>
      </View>
      {balances.error ? (
        <Problem
          error={balances.error}
          message="Couldn’t check your balance. Check your connection and retry."
          onRetry={() => void balances.refetch()}
        />
      ) : null}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <Tile busy={faucet.isPending} icon="droplet" label="Get practice money" onPress={() => faucet.mutate(text)} />
        <Tile icon="scan" label="Receive" onPress={() => setReceiving(true)} />
      </View>
      <Sheet onClose={() => setReceiving(false)} title="Receive" visible={receiving}>
        <T color="ink-muted" v="body-sm">
          Show this code to the seller so they can lock coins for you.
        </T>
        <View style={{ alignItems: 'center', gap: space[3] }}>
          <QrCode size={220} value={text} />
          <AddressChip address={text} />
        </View>
      </Sheet>
    </View>
  )
}

function Tile({ icon, label, onPress, busy }: { icon: IconName; label: string; onPress: () => void; busy?: boolean }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? c['surface-sunken'] : c.surface,
        borderColor: c.line,
        borderRadius: radius.md,
        borderWidth: 1,
        flex: 1,
        flexDirection: 'row',
        gap: space[3],
        minHeight: 56,
        padding: space[3],
      })}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c['brand-soft'],
          borderRadius: radius.pill,
          height: 32,
          justifyContent: 'center',
          width: 32,
        }}
      >
        {busy ? (
          <ActivityIndicator color={c['brand-ink']} size="small" />
        ) : (
          <Icon color="brand-ink" name={icon} size={18} />
        )}
      </View>
      <T style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 }}>{label}</T>
    </Pressable>
  )
}
