import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { T } from '@/components/ds/text'
import { useAccountGetBalance } from '@/features/account/use-account-get-balance'

export function AccountFeatureGetBalance({ address }: { address: PublicKey }) {
  const balance = useAccountGetBalance({ address })

  // Keep 'loading', 'error' and an actual zero balance apart, so a failed read never renders as 0 SOL.
  if (balance.data === undefined) {
    return (
      <T color="ink-muted" v="body-sm">
        Balance: {balance.isError ? 'Unable to load' : '…'}
      </T>
    )
  }

  // A failed refetch keeps the last known value, so label it instead of passing it off as current.
  return (
    <T color="ink-muted" v="body-sm">
      Balance: {balance.data / LAMPORTS_PER_SOL} SOL
      {balance.isError ? (
        <T color="alarm-ink" v="body-sm">
          {' '}
          (refresh failed)
        </T>
      ) : null}
    </T>
  )
}
