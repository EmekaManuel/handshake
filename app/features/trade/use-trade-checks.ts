import { useQuery } from '@tanstack/react-query'
import { apiGet, Quote, RiskResult, VerifyResult } from '@/utils/api'

const STALE_MS = 30_000

/** The three CoinGecko-backed checks a seller sees before locking. Each runs once the inputs are valid. */
export function useTradeChecks(mint: string | null, amount: number | null) {
  const verify = useQuery({
    queryKey: ['verify', mint],
    queryFn: ({ signal }) => apiGet<VerifyResult>(`/api/verify?ref=${mint}`, signal),
    enabled: !!mint,
    staleTime: STALE_MS,
    retry: 1,
  })
  const quote = useQuery({
    queryKey: ['quote', mint, amount],
    queryFn: ({ signal }) => apiGet<Quote>(`/api/quote?ref=${mint}&amount=${amount}`, signal),
    enabled: !!mint && amount !== null,
    staleTime: STALE_MS,
    // The rate on screen is the rate that gets agreed at lock, so it must not go stale.
    refetchInterval: STALE_MS,
    retry: 1,
  })
  const risk = useQuery({
    queryKey: ['risk', mint],
    queryFn: ({ signal }) => apiGet<RiskResult>(`/api/risk?ref=${mint}`, signal),
    enabled: !!mint,
    staleTime: STALE_MS,
    retry: 1,
  })
  return { verify, quote, risk }
}
