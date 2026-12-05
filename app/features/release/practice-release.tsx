import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ds/button'
import { Note } from '@/components/ds/card'
import type { Trade } from '@/features/escrow/escrow-client'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { apiPost, retryUnreachable } from '@/utils/api'
import { whenAppActive } from '@/utils/when-app-active'
import { signingProblem, useSignReleaseCodes } from './use-sign-release-codes'
import { formatError } from '@/utils/format-error'

export function PracticeRelease({ trade }: { trade: Trade }) {
  const signReleaseCodes = useSignReleaseCodes(trade)
  const refresh = useRefreshChain()
  const release = useMutation({
    mutationFn: async () => {
      const [code] = await signReleaseCodes([Math.floor(Date.now() / 1000)]).catch((error: Error) => {
        throw new Error(signingProblem(error))
      })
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
      {release.error ? <Note tone="alarm">{formatError(release.error)}</Note> : null}
      {release.data ? <Note tone="neutral">Release sent to devnet. Waiting for the trade to update.</Note> : null}
      <Button
        disabled={release.data?.confirmed}
        icon="scan"
        loading={release.isPending}
        onPress={() => release.mutate()}
        title={
          release.data?.confirmed ? 'Release confirmed' : release.data ? 'Retry release' : 'Sign and release with bot'
        }
      />
    </>
  )
}
