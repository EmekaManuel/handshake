// The practice bot's side of the escrow program, built from the same Anchor IDL the app uses.
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token'
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js'
import bs58 from 'bs58'
import { randomBytes } from 'node:crypto'
import idl from './idl/handshake_escrow.json' with { type: 'json' }
import { devnetConnection, keypairFromBase58, sendAndPoll } from './solana.js'

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')

export interface ChainTrade {
  address: string
  seller: string
  buyer: string
  mint: string
  /** Base units. */
  amount: bigint
  /** Unix seconds. */
  expiryTs: number
}

export interface Sent {
  signature: string
  confirmed: boolean
}

/** What the practice routes need from devnet, with the bot as seller. */
export interface PracticeChain {
  bot: string
  /** The bot's open trades, for one buyer or for all of them. */
  openTrades(buyer?: string): Promise<ChainTrade[]>
  fetchTrade(address: string): Promise<ChainTrade | null>
  lock(args: { buyer: string; amount: bigint; expirySecs: number; memo: string }): Promise<Sent & { trade: string }>
  release(trade: ChainTrade): Promise<Sent>
  /** Takes the tokens back from a trade that has expired. */
  reclaim(trade: ChainTrade): Promise<Sent>
}

type Instruction = (typeof idl.instructions)[number]
type Account = { name: string; signer?: boolean; writable?: boolean; address?: string }

/** One program instruction, with accounts in the IDL's order and with the IDL's signer and writable flags. */
export function instruction(
  programId: PublicKey,
  name: 'lock' | 'release' | 'reclaim' | 'cancel',
  keys: Record<string, PublicKey>,
  args: Buffer = Buffer.alloc(0),
): TransactionInstruction {
  const spec: Instruction = idl.instructions.find((i) => i.name === name)!
  return new TransactionInstruction({
    programId,
    keys: (spec.accounts as Account[]).map((account) => {
      const pubkey = account.address ? new PublicKey(account.address) : keys[account.name]
      if (!pubkey) throw new Error(`No key for the ${account.name} account`)
      return { pubkey, isSigner: !!account.signer, isWritable: !!account.writable }
    }),
    data: Buffer.concat([Buffer.from(spec.discriminator), args]),
  })
}

const u64 = (value: bigint): Buffer => {
  const out = Buffer.alloc(8)
  out.writeBigUInt64LE(value)
  return out
}

export const tradePda = (programId: PublicKey, seller: PublicKey, tradeId: bigint): PublicKey =>
  PublicKey.findProgramAddressSync([Buffer.from('trade'), seller.toBuffer(), u64(tradeId)], programId)[0]

export const vaultPda = (programId: PublicKey, trade: PublicKey): PublicKey =>
  PublicKey.findProgramAddressSync([Buffer.from('vault'), trade.toBuffer()], programId)[0]

const TRADE_DISCRIMINATOR = Buffer.from(idl.accounts.find((a) => a.name === 'Trade')!.discriminator)

/** Layout: discriminator, seller, buyer, mint, amount u64, expiry i64, trade id u64, bump. */
export function decodeTrade(address: string, data: Buffer): ChainTrade | null {
  if (data.length < 8 + 32 * 3 + 8 * 3 + 1 || !data.subarray(0, 8).equals(TRADE_DISCRIMINATOR)) return null
  const key = (at: number) => new PublicKey(data.subarray(at, at + 32)).toBase58()
  return {
    address,
    seller: key(8),
    buyer: key(40),
    mint: key(72),
    amount: data.readBigUInt64LE(104),
    expiryTs: Number(data.readBigInt64LE(112)),
  }
}

function tradeReader(connection: ReturnType<typeof devnetConnection>, programId: PublicKey) {
  return async (address: string): Promise<ChainTrade | null> => {
    const account = await connection.getAccountInfo(new PublicKey(address), 'confirmed')
    return account?.owner.equals(programId) ? decodeTrade(address, account.data) : null
  }
}

export function createTradeReader(rpcUrl?: string, programId?: string) {
  return tradeReader(devnetConnection(rpcUrl), new PublicKey(programId || idl.address))
}

export function createPracticeChain(args: {
  rpcUrl: string | undefined
  secretKey: string
  mint: string
  programId?: string
}): PracticeChain {
  const connection = devnetConnection(args.rpcUrl)
  const bot: Keypair = keypairFromBase58(args.secretKey)
  const mint = new PublicKey(args.mint)
  const programId = new PublicKey(args.programId || idl.address)
  const botToken = getAssociatedTokenAddressSync(mint, bot.publicKey)
  const programs = {
    token_program: TOKEN_PROGRAM_ID,
    associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
    system_program: SystemProgram.programId,
  }
  const send = (...instructions: TransactionInstruction[]) => sendAndPoll(connection, new Transaction().add(...instructions), [bot])

  const closing = (trade: ChainTrade) => {
    const address = new PublicKey(trade.address)
    return { ...programs, seller: bot.publicKey, mint: new PublicKey(trade.mint), trade: address, vault: vaultPda(programId, address) }
  }

  return {
    bot: bot.publicKey.toBase58(),

    async openTrades(buyer) {
      const filters = [
        { memcmp: { offset: 0, bytes: bs58.encode(TRADE_DISCRIMINATOR) } },
        { memcmp: { offset: 8, bytes: bot.publicKey.toBase58() } },
        ...(buyer ? [{ memcmp: { offset: 40, bytes: buyer } }] : []),
      ]
      const accounts = await connection.getProgramAccounts(programId, { commitment: 'confirmed', filters })
      return accounts.flatMap(({ pubkey, account }) => decodeTrade(pubkey.toBase58(), account.data) ?? [])
    },

    fetchTrade: tradeReader(connection, programId),

    async lock({ buyer, amount, expirySecs, memo }) {
      const tradeId = randomBytes(8).readBigUInt64LE()
      const trade = tradePda(programId, bot.publicKey, tradeId)
      const seconds = Buffer.alloc(8)
      seconds.writeBigInt64LE(BigInt(expirySecs))
      const lock = instruction(
        programId,
        'lock',
        { ...programs, seller: bot.publicKey, buyer: new PublicKey(buyer), mint, seller_token: botToken, trade, vault: vaultPda(programId, trade) },
        Buffer.concat([u64(tradeId), u64(amount), seconds]),
      )
      // The same memo the app writes, so the buyer's phone learns the reference token and rate from chain.
      const note = new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: bot.publicKey, isSigner: true, isWritable: false }],
        data: Buffer.from(memo, 'utf8'),
      })
      return { trade: trade.toBase58(), ...(await send(lock, note)) }
    },

    release(trade) {
      const buyer = new PublicKey(trade.buyer)
      return send(instruction(programId, 'release', { ...closing(trade), buyer, buyer_token: getAssociatedTokenAddressSync(new PublicKey(trade.mint), buyer) }))
    },

    reclaim(trade) {
      return send(instruction(programId, 'reclaim', { ...closing(trade), seller_token: getAssociatedTokenAddressSync(new PublicKey(trade.mint), bot.publicKey) }))
    },
  }
}
