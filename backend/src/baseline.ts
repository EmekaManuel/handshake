import type { Baseline } from './types.js'

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const isAddress = (v: unknown): v is string => typeof v === 'string' && ADDRESS_RE.test(v)
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const isFlag = (v: unknown): v is boolean | null => v === null || typeof v === 'boolean'

/** A baseline comes back from a phone, so nothing in it is trusted until its shape is checked. */
export function parseBaseline(value: unknown): Baseline | null {
  if (typeof value !== 'object' || value === null) return null
  const b = value as Record<string, unknown>
  const pool = b.topPool as Record<string, unknown> | null | undefined
  const holders = b.topHolders
  if (!isAddress(b.mint) || typeof b.takenAt !== 'string' || !Number.isFinite(Date.parse(b.takenAt))) return null
  if (!isFlag(b.mintAuthority) || !isFlag(b.freezeAuthority)) return null
  if (pool !== null && !(pool && isAddress(pool.address) && isAmount(pool.reserveUsd))) return null
  if (!Array.isArray(holders) || holders.length > 20) return null
  if (!holders.every((h) => h && isAddress(h.address) && isAmount(h.amount))) return null
  return {
    takenAt: b.takenAt,
    mint: b.mint,
    isStable: b.isStable === true,
    priceUsd: isAmount(b.priceUsd) ? b.priceUsd : null,
    mintAuthority: b.mintAuthority,
    freezeAuthority: b.freezeAuthority,
    topPool: pool ? { address: pool.address as string, reserveUsd: pool.reserveUsd as number } : null,
    topHolders: holders.map((h) => ({ address: h.address, amount: h.amount, label: typeof h.label === 'string' ? h.label : null })),
  }
}
