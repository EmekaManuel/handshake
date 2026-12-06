import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { fromBaseUnits } from '@/features/escrow/amounts'
import { escrowToken } from '@/features/escrow/escrow-token'
import { Trade, buildRequote } from '@/features/escrow/escrow-client'
import { Party } from '@/features/escrow/requote'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { Quote, apiGet } from '@/utils/api'

/** The number of coins in a trade. Other mints have unknown decimals, so no naira total. */
export const tradeTokens = (trade: Trade | null): number | null => {
  const token = trade ? escrowToken(trade.mint) : null
  return trade && token ? fromBaseUnits(trade.amount, token.decimals) : null
}

/** What the trade's coins are called: practice USDT or SOL. */
export const tradeSymbol = (trade: Trade | null): string => (trade ? (escrowToken(trade.mint)?.symbol ?? 'coins') : 'coins')

/** CoinGecko's rate for the reference token right now. */
export function useCurrentQuote(ref: string | undefined, amount: number | null) {
  return useQuery({
    queryKey: ['current-quote', ref, amount],
    queryFn: ({ signal }) => apiGet<Quote>(`/api/quote?ref=${ref}&amount=${amount}`, signal),
    enabled: !!ref && amount !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  })
}

export function useParty(trade: Trade | null): Party | null {
  const me = useMobileWallet().account?.address.toBase58()
  if (!trade || !me) return null
  return me === trade.seller ? 'seller' : me === trade.buyer ? 'buyer' : null
}

/** Signs a re-quote: an offer, or the acceptance of one, depending on what the other side has signed. */
export function useRequote(trade: Trade | null) {
  const { account } = useMobileWallet()
  const send = useSendInstructions()
  const refresh = useRefreshChain()
  return useMutation({
    mutationFn: async (rate: string) => {
      if (!account || !trade) throw new Error('Connect a wallet first.')
      await send(buildRequote(account.address, trade.address, rate))
    },
    onSettled: () => refresh(),
  })
}
