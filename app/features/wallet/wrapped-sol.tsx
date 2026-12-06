import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import { PublicKey } from '@solana/web3.js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Button } from '@/components/ds/button'
import { Card, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { buildUnwrapSol } from '@/features/escrow/escrow-client'
import { WSOL_MINT } from '@/features/escrow/escrow-token'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'

/**
 * Coins a trade sends you arrive as wrapped SOL when the trade was in SOL. Only you can turn them into plain SOL,
 * so this card offers it whenever some are waiting.
 */
export function WrappedSolCard({ owner }: { owner: string }) {
  const { connection } = useMobileWallet()
  const send = useSendInstructions()
  const client = useQueryClient()
  const waiting = useQuery({
    queryKey: ['wrapped-sol', owner],
    queryFn: async () => {
      const account = getAssociatedTokenAddressSync(new PublicKey(WSOL_MINT), new PublicKey(owner))
      const info = await connection.getAccountInfo(account, 'confirmed')
      if (!info) return 0
      return Number((await connection.getTokenAccountBalance(account, 'confirmed')).value.uiAmount ?? 0)
    },
    refetchInterval: 30_000,
  })
  const unwrap = useMutation({
    mutationFn: () => send([buildUnwrapSol(new PublicKey(owner))]),
    onSettled: () => void client.invalidateQueries({ queryKey: ['wrapped-sol', owner] }),
  })
  if (!waiting.data || waiting.data <= 0) return null
  return (
    <Card>
      <T v="label">SOL waiting for you</T>
      <T color="ink-muted" v="body-sm">
        {`A trade sent you ${waiting.data} SOL in a wrapped form. Turn it into plain SOL to spend it.`}
      </T>
      <Button loading={unwrap.isPending} onPress={() => unwrap.mutate()} size="md" title="Turn into SOL" />
      {unwrap.error ? <Problem error={unwrap.error} onRetry={() => unwrap.mutate()} /> : null}
    </Card>
  )
}
