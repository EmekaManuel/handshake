import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { TEST_MINT, TEST_TOKEN_DECIMALS } from './config'
import { Trade, fetchOutcome, fetchTrade, fetchTradeHistory, fetchTradesFor } from './escrow-client'
import type { TradeMemo } from './memo'
import { Settlement, settle } from './requote'
import { loadTradeRecord, saveTradeRecord } from './trade-records'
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

/** The reference token and the rate in force, with any re-quote waiting to be accepted. */
export interface TradeTerms extends TradeMemo, Settlement {
  lockedNgnPerToken: number
}

/**
 * `parties` must be passed whenever they can be known: without them a signed re-quote can't be checked,
 * and the lock rate would be reported as current. Pass undefined while the trade is still loading.
 */
export function useTradeTerms(address: string | null, parties: Trade | null | undefined, pollMs: number | false) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['trade-terms', address, parties?.seller ?? null, parties?.buyer ?? null],
    queryFn: async (): Promise<TradeTerms> => {
      const record = await loadTradeRecord(address!)
      // The on-chain memos are what both sides can trust; the local record covers the seller until they are indexed.
      const history = await fetchTradeHistory(connection, address!, parties ?? null).catch((error: unknown) => {
        if (record) return null
        throw error
      })
      const lock =
        history?.lock ??
        (record ? { ref: record.ref, ngnPerToken: record.lockedNgnPerToken ?? record.agreedNgnPerToken } : null)
      if (!lock) throw new Error('Trade terms are not visible on devnet yet')
      const settled = settle(lock.ngnPerToken, history?.messages ?? [], Math.floor(Date.now() / 1000))
      // Without the history, the last rate this phone saw agreed is the best there is.
      if (!history && record) settled.ngnPerToken = record.agreedNgnPerToken
      else if (history && parties && record && record.agreedNgnPerToken !== settled.ngnPerToken)
        await saveTradeRecord({
          ...record,
          agreedNgnPerToken: settled.ngnPerToken,
          lockedNgnPerToken: lock.ngnPerToken,
        })
      return { ref: lock.ref, lockedNgnPerToken: lock.ngnPerToken, ...settled }
    },
    enabled: !!address && parties !== undefined,
    retry: 5,
    staleTime: 10_000,
    refetchInterval: pollMs,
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
  // A closed trade's account is gone, so remember what it held while this screen was open.
  const [lastSeen, setLastSeen] = useState<Trade | null>(null)
  if (trade.data && trade.data !== lastSeen) setLastSeen(trade.data)
  const details = trade.data ?? lastSeen
  // Null only once the trade is known to be gone and this screen never saw it.
  const parties = details ?? (closed ? null : undefined)
  const terms = useTradeTerms(address, parties, trade.data ? 15_000 : false)
  return { trade, details, outcome, terms }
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
      ['trades', 'trade', 'trade-outcome', 'trade-terms', 'balances'].map((k) =>
        client.invalidateQueries({ queryKey: [k] }),
      ),
    )
}
