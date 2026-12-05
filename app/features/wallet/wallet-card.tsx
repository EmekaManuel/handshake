import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { QrCode } from '@/components/qr-code'
import { AddressChip } from '@/components/ds/address-chip'
import { Button } from '@/components/ds/button'
import { Card, Note } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { useBalances, useRefreshChain } from '@/features/escrow/use-trades'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { space } from '@/theme'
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
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <T color="ink-muted" v="label">
          Your devnet wallet
        </T>
        <AddressChip address={text} />
      </View>
      <AccountSwitcher />
      <T v="headline">
        {balances.data
          ? `${tokens(balances.data.token)} ${TEST_TOKEN_SYMBOL} · ${balances.data.sol.toFixed(3)} SOL`
          : balances.isError
            ? 'Couldn’t read balances from devnet'
            : 'Reading balances…'}
      </T>
      {mine && faucet.data ? (
        <Note icon="check" tone="brand">
          Sent {faucet.data.sol} SOL and {faucet.data.husdt} {TEST_TOKEN_SYMBOL}
          {faucet.data.confirmed ? '.' : ', waiting for devnet to confirm.'}
        </Note>
      ) : null}
      {mine && faucet.error ? <Note tone="alarm">{faucet.error.message}</Note> : null}
      <View style={{ gap: space[2] }}>
        <Button
          loading={faucet.isPending}
          onPress={() => faucet.mutate(text)}
          size="md"
          title="Get test funds"
          variant="secondary"
        />
        {showQr ? <QrCode size={200} value={text} /> : null}
        <Button
          onPress={() => setShowQr(!showQr)}
          size="md"
          title={showQr ? 'Hide my address code' : 'Show my address code to a seller'}
          variant="ghost"
        />
      </View>
    </Card>
  )
}
