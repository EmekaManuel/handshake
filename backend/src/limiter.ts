/**
 * In-memory rate limiter: one claim per key per window, plus a cap across all keys so a script
 * can't drain the wallet with fresh addresses. Per server instance, so on serverless it is best effort.
 */
export interface LimiterOptions {
  perKeyWindowMs: number
  totalMax: number
  totalWindowMs: number
  now?: () => number
}

export type Claim = { ok: true; release: () => void } | { ok: false; reason: 'key' | 'total'; retryAfterSec: number }

export function createLimiter(opts: LimiterOptions) {
  const now = opts.now ?? Date.now
  const byKey = new Map<string, number>()
  let recent: number[] = []

  return {
    take(key: string): Claim {
      const t = now()
      for (const [k, at] of byKey) if (t - at >= opts.perKeyWindowMs) byKey.delete(k)
      recent = recent.filter((at) => t - at < opts.totalWindowMs)

      const last = byKey.get(key)
      if (last !== undefined) return { ok: false, reason: 'key', retryAfterSec: Math.ceil((last + opts.perKeyWindowMs - t) / 1000) }
      if (recent.length >= opts.totalMax) {
        return { ok: false, reason: 'total', retryAfterSec: Math.ceil((recent[0]! + opts.totalWindowMs - t) / 1000) }
      }

      byKey.set(key, t)
      recent.push(t)
      return {
        ok: true,
        // Called when the claim failed before anything was sent, so the user can try again.
        release: () => {
          byKey.delete(key)
          const i = recent.lastIndexOf(t)
          if (i >= 0) recent.splice(i, 1)
        },
      }
    },
  }
}
