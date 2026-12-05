import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from '@solana/web3.js'
import { HUSDT_DECIMALS, devnetConnection, keypairFromBase58, sendAndPoll } from './solana.js'

export const FAUCET_SOL = 0.05
export const FAUCET_HUSDT = 100

export interface Faucet {
  send(recipient: string): Promise<{ signature: string; confirmed: boolean }>
}

/** Sends a judge's wallet 0.05 devnet SOL (for fees and rent) and 100 hUSDT (to trade with). */
export function createSolanaFaucet(args: { rpcUrl: string | undefined; secretKey: string; mint: string }): Faucet {
  const connection = devnetConnection(args.rpcUrl)
  const faucet = keypairFromBase58(args.secretKey)
  const mint = new PublicKey(args.mint)
  const source = getAssociatedTokenAddressSync(mint, faucet.publicKey)

  return {
    async send(recipient) {
      const owner = new PublicKey(recipient)
      const destination = getAssociatedTokenAddressSync(mint, owner)
      const tx = new Transaction().add(
        SystemProgram.transfer({ fromPubkey: faucet.publicKey, toPubkey: owner, lamports: FAUCET_SOL * LAMPORTS_PER_SOL }),
        createAssociatedTokenAccountIdempotentInstruction(faucet.publicKey, destination, owner, mint),
        createTransferCheckedInstruction(source, mint, destination, faucet.publicKey, BigInt(FAUCET_HUSDT) * 10n ** BigInt(HUSDT_DECIMALS), HUSDT_DECIMALS),
      )
      return sendAndPoll(connection, tx, [faucet])
    },
  }
}
