import { PublicKey } from '@solana/web3.js'

/** Accepts a bare address or a "solana:<address>" QR. Returns null unless it is a normal wallet address. */
export function parseWalletAddress(text: string): string | null {
  const value = text
    .trim()
    .replace(/^solana:/, '')
    .split('?')[0]!
  if (value.length < 32 || value.length > 44) return null
  try {
    const key = new PublicKey(value)
    return PublicKey.isOnCurve(key.toBytes()) ? key.toBase58() : null
  } catch {
    return null
  }
}
