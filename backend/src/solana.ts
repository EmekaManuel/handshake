import { Connection, Keypair, PublicKey, Transaction, clusterApiUrl } from '@solana/web3.js'
import bs58 from 'bs58'

export const HUSDT_DECIMALS = 6

/** The backend only ever signs on devnet (or a local validator). */
export function devnetConnection(rpcUrl: string | undefined): Connection {
  const url = rpcUrl || clusterApiUrl('devnet')
  if (/mainnet/i.test(url)) throw new Error('SOLANA_RPC_URL must point at devnet')
  return new Connection(url, 'confirmed')
}

export const keypairFromBase58 = (secret: string): Keypair => Keypair.fromSecretKey(bs58.decode(secret))

export function isSolanaAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false
  try {
    return new PublicKey(value).toBase58() === value
  } catch {
    return false
  }
}

/** A normal wallet address (on the ed25519 curve), not a program-derived account. */
export function isWalletAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false
  try {
    return PublicKey.isOnCurve(new PublicKey(value).toBytes())
  } catch {
    return false
  }
}

/**
 * Sends a transaction and polls for confirmation (no websockets, which serverless hosts handle badly).
 * Throws if it could not be sent or failed on chain. `confirmed: false` means it was sent but not seen yet.
 */
export async function sendAndPoll(
  connection: Connection,
  tx: Transaction,
  signers: Keypair[],
  timeoutMs = 25_000,
): Promise<{ signature: string; confirmed: boolean }> {
  const { blockhash } = await connection.getLatestBlockhash('confirmed')
  tx.recentBlockhash = blockhash
  tx.feePayer = signers[0]!.publicKey
  tx.sign(...signers)
  const signature = await connection.sendRawTransaction(tx.serialize())

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000))
    const status = (await connection.getSignatureStatuses([signature]).catch(() => null))?.value[0]
    if (status?.err) throw new Error('Transaction failed on chain')
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return { signature, confirmed: true }
    }
  }
  return { signature, confirmed: false }
}
