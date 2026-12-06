import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ds/button'
import { Note, Problem } from '@/components/ds/card'
import type { Trade } from '@/features/escrow/escrow-client'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { apiPost, retryUnreachable } from '@/utils/api'
import { whenAppActive } from '@/utils/when-app-active'
import { useSignReleaseCodes } from './use-sign-release-codes'

export function PracticeRelease({ trade }: { trade: Trade }) {
  const signReleaseCodes = useSignReleaseCodes(trade)
  const refresh = useRefreshChain()
  const release = useMutation({
    mutationFn: async () => {
      const [code] = await signReleaseCodes([Math.floor(Date.now() / 1000)])
      if (!code) throw new Error('The wallet returned no signed code.')
      await whenAppActive()
      return retryUnreachable(() =>
        apiPost<{ confirmed: boolean }>('/api/practice/release', { trade: trade.address, qrPayload: code.text }),
      )
    },
    onSettled: () => void refresh(),
  })
  return (
    <>
      {release.error ? (
        <Problem
          error={release.error}
          message="Couldn’t get the coins. Check the trade and retry."
          onRetry={() => release.mutate()}
        />
      ) : null}
      {release.data ? <Note tone="neutral">Request sent. Check the trade in a moment.</Note> : null}
      <Button
        disabled={release.data?.confirmed}
        icon="scan"
        loading={release.isPending}
        onPress={() => release.mutate()}
        title={release.data?.confirmed ? 'Coins sent' : release.data ? 'Check again' : 'Confirm and get coins'}
      />
    </>
  )
}
