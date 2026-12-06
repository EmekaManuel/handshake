// Everything that talks to the escrow program. Instructions are built from the Anchor IDL.
// No React Native imports here, so it can also run under Node for a quick check against devnet.
import { BN, EventParser, Program } from '@anchor-lang/core'
import { createMemoInstruction } from '@solana/spl-memo'
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createCloseAccountInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { Connection, PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js'
import type { HandshakeEscrow } from '@/idl/handshake_escrow'
import idl from '@/idl/handshake_escrow.json'
import { PROGRAM_ID } from './config'
import { WSOL_MINT } from './escrow-token'
import { TradeMemo, encodeTradeMemo, parseTradeMemo } from './memo'
import { RateMessage, encodeRequote, parseRequote } from './requote'

export interface Trade {
  address: string
  seller: string
  buyer: string
  mint: string
  /** Base units. */
  amount: bigint
  /** Unix seconds. */
  expiryTs: number
  tradeId: string
}

export type Outcome = 'released' | 'cancelled' | 'reclaimed'

export function getProgram(connection: Connection): Program<HandshakeEscrow> {
  return new Program<HandshakeEscrow>({ ...idl, address: PROGRAM_ID } as unknown as HandshakeEscrow, { connection })
}

const programKey = () => new PublicKey(PROGRAM_ID)

export function tradePda(seller: PublicKey, tradeId: BN): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('trade'), seller.toBuffer(), tradeId.toArrayLike(Buffer, 'le', 8)],
    programKey(),
  )[0]
}

export function vaultPda(trade: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from('vault'), trade.toBuffer()], programKey())[0]
}

export function randomTradeId(): BN {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return new BN(Array.from(bytes), 'le')
}

/** The lock instruction plus the memo naming the reference token and agreed rate. */
export async function buildLock(args: {
  connection: Connection
  seller: PublicKey
  buyer: PublicKey
  mint: PublicKey
  amount: bigint
  expirySecs: number
  memo: TradeMemo
  tradeId?: BN
}): Promise<{ trade: PublicKey; instructions: TransactionInstruction[] }> {
  const tradeId = args.tradeId ?? randomTradeId()
  const trade = tradePda(args.seller, tradeId)
  // SOL is not a token, so the seller first puts it into their wrapped-SOL account, in the same transaction.
  const wrap = args.mint.toBase58() === WSOL_MINT ? buildWrapSol(args.seller, args.amount) : []
  const lock = await getProgram(args.connection)
    .methods.lock(tradeId, new BN(args.amount.toString()), new BN(args.expirySecs))
    .accountsPartial({
      seller: args.seller,
      buyer: args.buyer,
      mint: args.mint,
      sellerToken: getAssociatedTokenAddressSync(args.mint, args.seller),
      trade,
      vault: vaultPda(trade),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction()
  return { trade, instructions: [...wrap, lock, createMemoInstruction(encodeTradeMemo(args.memo), [args.seller])] }
}

/** Moves `lamports` of the owner's SOL into their wrapped-SOL account, creating it if needed. */
export function buildWrapSol(owner: PublicKey, lamports: bigint): TransactionInstruction[] {
  const mint = new PublicKey(WSOL_MINT)
  const account = getAssociatedTokenAddressSync(mint, owner)
  return [
    createAssociatedTokenAccountIdempotentInstruction(owner, account, owner, mint),
    SystemProgram.transfer({ fromPubkey: owner, toPubkey: account, lamports }),
    createSyncNativeInstruction(account),
  ]
}

/** Turns all of the owner's wrapped SOL back into plain SOL and closes the account. Only the owner can do this. */
export function buildUnwrapSol(owner: PublicKey): TransactionInstruction {
  const account = getAssociatedTokenAddressSync(new PublicKey(WSOL_MINT), owner)
  return createCloseAccountInstruction(account, owner, owner)
}

/** The seller hands the escrow to the buyer, creating the buyer's token account if they have none. */
export async function buildRelease(connection: Connection, t: Trade): Promise<TransactionInstruction> {
  const trade = new PublicKey(t.address)
  const buyer = new PublicKey(t.buyer)
  const mint = new PublicKey(t.mint)
  return getProgram(connection)
    .methods.release()
    .accountsPartial({
      seller: new PublicKey(t.seller),
      buyer,
      mint,
      trade,
      vault: vaultPda(trade),
      buyerToken: getAssociatedTokenAddressSync(mint, buyer),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction()
}

export async function buildCancel(connection: Connection, t: Trade): Promise<TransactionInstruction> {
  const trade = new PublicKey(t.address)
  const seller = new PublicKey(t.seller)
  const mint = new PublicKey(t.mint)
  return getProgram(connection)
    .methods.cancel()
    .accountsPartial({
      buyer: new PublicKey(t.buyer),
      seller,
      mint,
      trade,
      vault: vaultPda(trade),
      sellerToken: getAssociatedTokenAddressSync(mint, seller),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    })
    .instruction()
}

export async function buildReclaim(connection: Connection, t: Trade): Promise<TransactionInstruction> {
  const trade = new PublicKey(t.address)
  const seller = new PublicKey(t.seller)
  const mint = new PublicKey(t.mint)
  return getProgram(connection)
    .methods.reclaim()
    .accountsPartial({
      seller,
      mint,
      trade,
      vault: vaultPda(trade),
      sellerToken: getAssociatedTokenAddressSync(mint, seller),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    })
    .instruction()
}

type RawTrade = { seller: PublicKey; buyer: PublicKey; mint: PublicKey; amount: BN; expiryTs: BN; tradeId: BN }

const toTrade = (address: PublicKey, a: RawTrade): Trade => ({
  address: address.toBase58(),
  seller: a.seller.toBase58(),
  buyer: a.buyer.toBase58(),
  mint: a.mint.toBase58(),
  amount: BigInt(a.amount.toString()),
  expiryTs: a.expiryTs.toNumber(),
  tradeId: a.tradeId.toString(),
})

/** Null once the trade is closed (released, cancelled or reclaimed) or if it never existed. */
export async function fetchTrade(connection: Connection, address: string): Promise<Trade | null> {
  const key = new PublicKey(address)
  const account = await getProgram(connection).account.trade.fetchNullable(key, 'confirmed')
  return account ? toTrade(key, account) : null
}

/** Open trades where `owner` is the seller or the buyer, soonest expiry first. */
export async function fetchTradesFor(connection: Connection, owner: PublicKey): Promise<Trade[]> {
  const accounts = getProgram(connection).account.trade
  // Account layout: 8-byte discriminator, seller (32), buyer (32), ...
  const [asSeller, asBuyer] = await Promise.all(
    [8, 40].map((offset) => accounts.all([{ memcmp: { offset, bytes: owner.toBase58() } }])),
  )
  const byAddress = new Map<string, Trade>()
  for (const { publicKey, account } of [...asSeller!, ...asBuyer!])
    byAddress.set(publicKey.toBase58(), toTrade(publicKey, account))
  return [...byAddress.values()].sort((a, b) => a.expiryTs - b.expiryTs)
}

/**
 * One side's offer, or acceptance, of a new rate. The zero-lamport transfer moves nothing; it lists the
 * transaction under the trade address, where the other phone looks for it.
 */
export function buildRequote(signer: PublicKey, trade: string, rate: string): TransactionInstruction[] {
  return [
    SystemProgram.transfer({ fromPubkey: signer, toPubkey: new PublicKey(trade), lamports: 0 }),
    createMemoInstruction(encodeRequote(trade, rate), [signer]),
  ]
}

// Who signed a confirmed transaction never changes, so each is only fetched once.
const signersBySignature = new Map<string, string[]>()

async function signersOf(connection: Connection, signature: string): Promise<string[]> {
  const known = signersBySignature.get(signature)
  if (known) return known
  const tx = await connection.getTransaction(signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 })
  // Skipping one would quietly put an older rate back in force.
  if (!tx) throw new Error('Devnet has not returned a signed re-quote yet')
  const { message } = tx.transaction
  const signers = message.staticAccountKeys.slice(0, message.header.numRequiredSignatures).map((k) => k.toBase58())
  signersBySignature.set(signature, signers)
  return signers
}

/**
 * What the trade address has been told: the lock memo (its oldest transaction) and, if the parties are
 * known, the re-quotes they signed, oldest first. A memo signed by anyone else is ignored.
 */
export async function fetchTradeHistory(
  connection: Connection,
  address: string,
  parties: { seller: string; buyer: string } | null,
): Promise<{ lock: TradeMemo | null; messages: RateMessage[] }> {
  const newestFirst = await connection.getSignaturesForAddress(new PublicKey(address), { limit: 1000 }, 'confirmed')
  const history = newestFirst.reverse().filter((s) => !s.err)
  const lock = parseTradeMemo(history[0]?.memo)
  const messages: RateMessage[] = []
  if (!parties) return { lock, messages }
  for (const entry of history) {
    const rate = parseRequote(entry.memo, address)
    if (!rate) continue
    const signers = await signersOf(connection, entry.signature)
    const at = entry.blockTime ?? Math.floor(Date.now() / 1000)
    for (const by of ['seller', 'buyer'] as const) if (signers.includes(parties[by])) messages.push({ by, rate, at })
  }
  return { lock, messages }
}

/** How a closed trade ended, read from the program's event in its last successful transaction. */
export async function fetchOutcome(
  connection: Connection,
  address: string,
): Promise<{ outcome: Outcome; signature: string } | null> {
  const program = getProgram(connection)
  const history = await connection.getSignaturesForAddress(new PublicKey(address), { limit: 20 }, 'confirmed')
  for (const { signature, err } of history) {
    if (err) continue
    const tx = await connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    const logs = tx?.meta?.logMessages
    if (!logs) continue
    for (const event of new EventParser(program.programId, program.coder).parseLogs(logs)) {
      const name = event.name.toLowerCase()
      if (name === 'released' || name === 'cancelled' || name === 'reclaimed') return { outcome: name, signature }
    }
  }
  return null
}

/** Turns program logs from a failed dry run into a sentence a person can act on. */
export function explainFailure(logs: readonly string[] | null | undefined, err: unknown): string {
  const text = (logs ?? []).join('\n')
  const anchor = /Error Code: (\w+)\. Error Number: \d+\. Error Message: ([^\n]+?)\.?$/m.exec(text)
  if (anchor?.[1] === 'AccountNotInitialized' && /account: trade/.test(text)) return 'This trade is already closed.'
  if (anchor?.[1] === 'AccountNotInitialized' && /account: seller_token/.test(text))
    return 'This wallet has no practice USDT yet. Get test funds on the home screen.'
  if (anchor) return `${anchor[2]}.`
  if (/insufficient funds/i.test(text)) return 'Not enough practice USDT for this trade.'
  if (
    /insufficient lamports/i.test(text) ||
    JSON.stringify(err).includes('AccountNotFound') ||
    JSON.stringify(err).includes('InsufficientFunds')
  )
    return 'Not enough devnet SOL to pay for this. Get test funds on the home screen.'
  return `The transaction would fail: ${JSON.stringify(err)}`
}
