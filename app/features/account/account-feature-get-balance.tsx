import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { useAccountGetBalance } from '@/features/account/use-account-get-balance'

export function AccountFeatureGetBalance({ address }: { address: PublicKey }) {
  const balance = useAccountGetBalance({ address })

  if (balance.isError) {
    return (
      <Problem
        error={balance.error}
        message="Balance unavailable. Check your connection and retry."
        onRetry={() => void balance.refetch()}
      />
    )
  }

  // Keep 'loading', 'error' and an actual zero balance apart, so a failed read never renders as 0 SOL.
  if (balance.data === undefined) {
    return (
      <T color="ink-muted" v="body-sm">
        Checking balance…
      </T>
    )
  }

  return (
    <T color="ink-muted" v="body-sm">
      Balance: {balance.data / LAMPORTS_PER_SOL} SOL
    </T>
  )
}
