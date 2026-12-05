// Everything that talks to the escrow program. Instructions are built from the Anchor IDL.
// No React Native imports here, so it can also run under Node for a quick check against devnet.
import { BN, EventParser, Program } from '@anchor-lang/core'
import { createMemoInstruction } from '@solana/spl-memo'
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token'
import { Connection, PublicKey, TransactionInstruction } from '@solana/web3.js'
import type { HandshakeEscrow } from '@/idl/handshake_escrow'
import idl from '@/idl/handshake_escrow.json'
import { PROGRAM_ID } from './config'
import { TradeMemo, encodeTradeMemo, parseTradeMemo } from './memo'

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
  return { trade, instructions: [lock, createMemoInstruction(encodeTradeMemo(args.memo), [args.seller])] }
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

/** The memo from the oldest transaction on the trade address, which is the lock itself. */
export async function fetchTradeMemo(connection: Connection, address: string): Promise<TradeMemo | null> {
  const history = await connection.getSignaturesForAddress(new PublicKey(address), { limit: 1000 }, 'confirmed')
  const oldest = [...history].reverse().find((s) => !s.err)
  return parseTradeMemo(oldest?.memo)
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
    return 'This wallet has no hUSDT yet. Get test funds on the home screen.'
  if (anchor) return `${anchor[2]}.`
  if (/insufficient funds/i.test(text)) return 'Not enough hUSDT for this trade.'
  if (
    /insufficient lamports/i.test(text) ||
    JSON.stringify(err).includes('AccountNotFound') ||
    JSON.stringify(err).includes('InsufficientFunds')
  )
    return 'Not enough devnet SOL to pay for this. Get test funds on the home screen.'
  return `The transaction would fail: ${JSON.stringify(err)}`
}
