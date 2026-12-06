// The release handshake: the buyer signs a short-lived message, and the seller's phone checks it before
// releasing. No React Native imports. The practice bot runs these same checks: backend/src/release-qr.ts is a
// copy of app/features/release/release-qr.ts, and a backend test fails if the two ever differ.
import { PublicKey } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'

/** A code dated more than this far from the seller's clock is refused. */
export const RELEASE_TTL_SECS = 120
/** A new code replaces the one on screen this often. */
export const RELEASE_REFRESH_SECS = 90
/** Codes signed in one wallet approval, so the wallet doesn't reopen at every refresh. */
export const CODES_PER_APPROVAL = 3

export interface ReleasePayload {
  v: 1
  trade: string
  buyer: string
  /** Unix seconds. */
  ts: number
  /** Base58 ed25519 signature of `releaseMessage(trade, ts)`. */
  sig: string
}

export const releaseMessage = (trade: string, ts: number): Uint8Array =>
  new TextEncoder().encode(`handshake:v1:${trade}:${ts}`)

export function encodeReleasePayload(args: {
  trade: string
  buyer: string
  ts: number
  signature: Uint8Array
}): string {
  const payload: ReleasePayload = {
    v: 1,
    trade: args.trade,
    buyer: args.buyer,
    ts: args.ts,
    sig: bs58.encode(args.signature),
  }
  return JSON.stringify(payload)
}

function decodes(value: unknown, bytes: number): value is string {
  if (typeof value !== 'string' || value.length > 100) return false
  try {
    return bs58.decode(value).length === bytes
  } catch {
    return false
  }
}

/** Null unless the text has exactly the shape of a release code. Says nothing about whether it is genuine. */
export function parseReleasePayload(text: string): ReleasePayload | null {
  if (text.length > 1000) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { v, trade, buyer, ts, sig } = value as Record<string, unknown>
  if (v !== 1 || !decodes(trade, 32) || !decodes(buyer, 32) || !decodes(sig, nacl.sign.signatureLength)) return null
  if (typeof ts !== 'number' || !Number.isSafeInteger(ts) || ts <= 0) return null
  return { v, trade, buyer, ts, sig }
}

export type CheckId = 'code' | 'trade' | 'locked' | 'buyer' | 'signature' | 'time'

export interface Check {
  id: CheckId
  label: string
  /** `unchecked` when an earlier failure leaves nothing to check it against. */
  state: 'passed' | 'failed' | 'unchecked'
  /** Why it failed, in words the seller can act on. */
  problem: string | null
}

export interface Verdict {
  /** True only when every check passed. */
  ok: boolean
  checks: Check[]
  payload: ReleasePayload | null
}

const LABELS: Record<CheckId, string> = {
  code: 'A Handshake buyer code',
  trade: 'Made for this trade',
  locked: 'Coins still locked',
  buyer: 'Matches this buyer',
  signature: 'Confirmed in the buyer’s wallet',
  time: 'Made in the last 2 minutes',
}

function signedBy(payload: ReleasePayload, wallet: string): boolean {
  try {
    return nacl.sign.detached.verify(
      releaseMessage(payload.trade, payload.ts),
      bs58.decode(payload.sig),
      new PublicKey(wallet).toBytes(),
    )
  } catch {
    return false
  }
}

const span = (secs: number) => (secs < 120 ? `${secs} seconds` : `${Math.round(secs / 60)} minutes`)

/**
 * Every rule of the release protocol. `onChain` is the trade as devnet has it now, or null once it is
 * closed; the buyer and signature are checked against it, never against what the code claims.
 */
export function verifyRelease(
  text: string,
  expected: { trade: string; onChain: { buyer: string } | null; now: number },
): Verdict {
  const payload = parseReleasePayload(text)
  const { onChain, now } = expected

  const results: Record<CheckId, string | null | undefined> = {
    // undefined = not checked, null = passed, a string = why it failed
    code: payload ? null : 'This isn’t a buyer code. Ask the buyer for a new one.',
    trade: undefined,
    locked: onChain ? null : 'This trade is closed. Go back and check its status.',
    buyer: undefined,
    signature: undefined,
    time: undefined,
  }

  if (payload) {
    results.trade = payload.trade === expected.trade ? null : 'This code is for another trade. Ask for the right code.'
    const age = now - payload.ts
    results.time =
      Math.abs(age) <= RELEASE_TTL_SECS
        ? null
        : age > 0
          ? `It is ${span(age)} old. Ask the buyer to show a new code.`
          : `It is dated ${span(-age)} ahead. Check that both phones show the right time.`
    if (onChain) {
      results.buyer =
        payload.buyer === onChain.buyer ? null : 'This code is from another wallet. Ask the buyer to switch wallets.'
      results.signature = signedBy(payload, onChain.buyer)
        ? null
        : 'The buyer’s wallet didn’t confirm this code. Ask for a new one.'
    }
  }

  const checks = (Object.keys(LABELS) as CheckId[]).map((id): Check => {
    const result = results[id]
    return {
      id,
      label: LABELS[id],
      state: result === undefined ? 'unchecked' : result === null ? 'passed' : 'failed',
      problem: result ?? null,
    }
  })
  return { ok: checks.every((check) => check.state === 'passed'), checks, payload }
}

/** Seconds before this code is too old to release against. */
export const secondsLeft = (payload: ReleasePayload, now: number): number => payload.ts + RELEASE_TTL_SECS - now

/** The timestamps to sign in one approval: now, then one for each refresh after it. */
export const releaseTimes = (now: number, count = CODES_PER_APPROVAL): number[] =>
  Array.from({ length: count }, (_, i) => now + i * RELEASE_REFRESH_SECS)

/** The code whose turn it is, oldest first in `codes`. Null once the last one has had its turn. */
export function currentCode<T extends { ts: number }>(codes: T[], now: number): T | null {
  const last = codes.at(-1)
  if (!last || now >= last.ts + RELEASE_REFRESH_SECS) return null
  return codes.filter((code) => code.ts <= now).at(-1) ?? codes[0]!
}
