import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token'
import { address, createSolanaRpc } from '@solana/kit'

const TTL_MS = 10 * 60_000
const TIMEOUT_MS = 8_000

/** True when the wallet holds a Seeker Genesis Token, false when it does not, null when it could not be read. */
export type SeekerCheck = (wallet: string) => Promise<boolean | null>

/**
 * Reads mainnet through Solana Mobile's official SGT package, which checks the token's group membership
 * on chain. Results are kept for 10 minutes. A failed read is never kept, so it cannot hide a holder.
 */
export function createSeekerCheck(rpcUrl: string, now: () => number = Date.now): SeekerCheck {
  const rpc = createSolanaRpc(rpcUrl)
  const cache = new Map<string, { at: number; holder: boolean }>()
  return async (wallet) => {
    const hit = cache.get(wallet)
    if (hit && now() - hit.at < TTL_MS) return hit.holder
    try {
      const holder = await hasSeekerGenesisToken(rpc, address(wallet), { abortSignal: AbortSignal.timeout(TIMEOUT_MS) })
      cache.set(wallet, { at: now(), holder })
      return holder
    } catch {
      return null
    }
  }
}
