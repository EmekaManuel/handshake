import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token'
import { PublicKey, SystemProgram, Transaction } from '@solana/web3.js'
import idl from './idl/handshake_escrow.json' with { type: 'json' }
import { type ChainTrade, decodeTrade, instruction, vaultPda } from './escrow.js'
import { devnetConnection } from './solana.js'

/** What happened to a trade that is no longer open, read from its last transaction. */
export type Ending = 'released' | 'cancelled' | 'reclaimed' | 'closed'

export interface BlinkChain {
  /** The open trade, or null when the account is gone or was never ours. */
  readTrade(address: string): Promise<ChainTrade | null>
  /** How a closed trade ended. Null when this address has no history at all, so it was never a trade. */
  readEnding(address: string): Promise<Ending | null>
  /** The `handshake:v1;ref=…;ngn=…` memo from the lock transaction, if any. */
  readMemo(address: string): Promise<string | null>
  /** An unsigned cancel transaction for the buyer to sign, as base64. */
  buildCancel(trade: ChainTrade, account: string): Promise<string>
}

export function createBlinkChain(rpcUrl?: string, programId?: string): BlinkChain {
  const connection = devnetConnection(rpcUrl)
  const program = new PublicKey(programId || idl.address)

  const signatures = (address: string) =>
    connection.getSignaturesForAddress(new PublicKey(address), { limit: 1000 }, 'confirmed')

  return {
    async readTrade(address) {
      const account = await connection.getAccountInfo(new PublicKey(address), 'confirmed')
      return account?.owner.equals(program) ? decodeTrade(address, account.data) : null
    },

    async readEnding(address) {
      const [latest] = await signatures(address).then((list) => list.slice(0, 1))
      if (!latest) return null
      const tx = await connection.getTransaction(latest.signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 })
      const logs = (tx?.meta?.logMessages ?? []).join('\n')
      // Only a transaction that ran our program can have ended a trade.
      if (!logs.includes(`Program ${program.toBase58()} invoke`)) return null
      if (/Instruction: Release/i.test(logs)) return 'released'
      if (/Instruction: Cancel/i.test(logs)) return 'cancelled'
      if (/Instruction: Reclaim/i.test(logs)) return 'reclaimed'
      return 'closed'
    },

    async readMemo(address) {
      const list = await signatures(address)
      // Newest first: the lock transaction, with the memo, is the oldest.
      return list.at(-1)?.memo ?? null
    },

    async buildCancel(trade, account) {
      const tradeKey = new PublicKey(trade.address)
      const mint = new PublicKey(trade.mint)
      const seller = new PublicKey(trade.seller)
      const ix = instruction(program, 'cancel', {
        buyer: new PublicKey(trade.buyer),
        seller,
        mint,
        trade: tradeKey,
        vault: vaultPda(program, tradeKey),
        seller_token: getAssociatedTokenAddressSync(mint, seller),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
        system_program: SystemProgram.programId,
      })
      const { blockhash } = await connection.getLatestBlockhash('confirmed')
      const tx = new Transaction({ feePayer: new PublicKey(account), recentBlockhash: blockhash }).add(ix)
      return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
    },
  }
}
