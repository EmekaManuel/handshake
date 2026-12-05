import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { TEST_MINT, TEST_TOKEN_DECIMALS } from './config'
import { fetchOutcome, fetchTrade, fetchTradeMemo, fetchTradesFor } from './escrow-client'
import { loadTradeRecord } from './trade-records'
import { fromBaseUnits } from './amounts'

export function useMyTrades(owner: PublicKey | undefined) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['trades', owner?.toBase58()],
    queryFn: () => fetchTradesFor(connection, owner!),
    enabled: !!owner,
    refetchInterval: 20_000,
  })
}

export function useTrade(address: string | null) {
  const { connection } = useMobileWallet()
  const trade = useQuery({
    queryKey: ['trade', address],
    queryFn: () => fetchTrade(connection, address!),
    enabled: !!address,
    // Keeps looking even when nothing is there: an invite can arrive before the lock is confirmed.
    refetchInterval: 10_000,
  })
  const closed = trade.data === null
  const outcome = useQuery({
    queryKey: ['trade-outcome', address],
    queryFn: () => fetchOutcome(connection, address!),
    enabled: !!address && closed,
    // A just-sent transaction can take a moment to show up in history.
    refetchInterval: (query) => (query.state.data ? false : 4_000),
  })
  // The on-chain memo is what both sides can trust; the local record covers the seller until it is indexed.
  const terms = useQuery({
    queryKey: ['trade-terms', address],
    queryFn: async () => {
      const [memo, record] = await Promise.all([
        fetchTradeMemo(connection, address!).catch(() => null),
        loadTradeRecord(address!),
      ])
      const terms = memo ?? (record ? { ref: record.ref, ngnPerToken: record.agreedNgnPerToken } : null)
      if (!terms) throw new Error('Trade terms are not visible on devnet yet')
      return terms
    },
    enabled: !!address,
    retry: 5,
    staleTime: Infinity,
  })
  return { trade, outcome, terms }
}

export function useBalances(owner: PublicKey | undefined) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['balances', owner?.toBase58()],
    queryFn: async () => {
      const ata = getAssociatedTokenAddressSync(new PublicKey(TEST_MINT), owner!)
      const [lamports, token] = await Promise.all([
        connection.getBalance(owner!, 'confirmed'),
        connection
          .getAccountInfo(ata, 'confirmed')
          .then(async (info) => (info ? (await connection.getTokenAccountBalance(ata)).value.amount : '0')),
      ])
      return { sol: lamports / LAMPORTS_PER_SOL, token: fromBaseUnits(BigInt(token), TEST_TOKEN_DECIMALS) }
    },
    enabled: !!owner,
    refetchInterval: 30_000,
  })
}

/** Call after anything that changes the chain. */
export function useRefreshChain() {
  const client = useQueryClient()
  return () =>
    Promise.all(
      ['trades', 'trade', 'trade-outcome', 'balances'].map((k) => client.invalidateQueries({ queryKey: [k] })),
    )
}
