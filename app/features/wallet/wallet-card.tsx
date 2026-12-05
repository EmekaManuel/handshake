import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { QrCode } from '@/components/qr-code'
import { Card, PrimaryButton, TextLink, colors } from '@/components/ui'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { useBalances, useRefreshChain } from '@/features/escrow/use-trades'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { apiPost } from '@/utils/api'
import { tokens } from '@/utils/format'

type FaucetResult = { signature: string; confirmed: boolean; sol: number; husdt: number }

export function WalletCard({ address }: { address: PublicKey }) {
  const text = address.toBase58()
  const balances = useBalances(address)
  const refresh = useRefreshChain()
  const [showQr, setShowQr] = useState(false)
  const faucet = useMutation({
    mutationFn: (to: string) => apiPost<FaucetResult>('/api/faucet', { address: to }),
    onSettled: () => void refresh(),
  })
  // A result belongs to the account that asked for it.
  const mine = faucet.variables === text

  return (
    <Card title="Your wallet (devnet)">
      <AccountSwitcher />
      <Text selectable>{text}</Text>
      <Text style={{ fontSize: 18, fontWeight: '700' }}>
        {balances.data
          ? `${tokens(balances.data.token)} ${TEST_TOKEN_SYMBOL}  ·  ${balances.data.sol.toFixed(3)} SOL`
          : balances.isError
            ? 'Couldn’t read balances from devnet'
            : 'Reading balances…'}
      </Text>
      <PrimaryButton busy={faucet.isPending} onPress={() => faucet.mutate(text)} title="Get test funds" />
      {mine && faucet.data ? (
        <Text style={{ color: colors.green }}>
          Sent {faucet.data.sol} SOL and {faucet.data.husdt} {TEST_TOKEN_SYMBOL}
          {faucet.data.confirmed ? '.' : ', waiting for devnet to confirm.'}
        </Text>
      ) : null}
      {mine && faucet.error ? <Text style={{ color: colors.red }}>{faucet.error.message}</Text> : null}
      <View style={{ alignItems: 'center', gap: 8 }}>
        <TextLink
          label={showQr ? 'Hide my address QR' : 'Show my address QR (for a seller to scan)'}
          onPress={() => setShowQr(!showQr)}
        />
        {showQr ? <QrCode size={200} value={text} /> : null}
      </View>
    </Card>
  )
}
