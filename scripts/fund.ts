// Creates (or loads) the bot and faucet wallets, funds them with devnet SOL and hUSDT, and prints their PUBLIC keys.
// Secret keys are written to backend/.env (git-ignored) and never printed. Safe to re-run: it only tops up.
import { getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token'
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js'
import bs58 from 'bs58'
import {
  APP_ENV,
  BACKEND_ENV,
  BOT_KEY_PATH,
  DEPLOYER_PATH,
  FAUCET_KEY_PATH,
  HUSDT_DECIMALS,
  MINT_KEY_PATH,
  connect,
  loadKeypair,
  loadOrCreateKeypair,
  setEnvValue,
  sol,
} from './lib'

const connection = connect()
const deployer = loadKeypair(DEPLOYER_PATH)
const mint = loadKeypair(MINT_KEY_PATH).publicKey // run mint-test-token first

// Targets. The faucet gives each judge 0.05 SOL + 100 hUSDT, the bot only needs fees and its practice trades.
const TARGETS = {
  faucet: { sol: 3, husdt: 1_000_000 },
  bot: { sol: 1, husdt: 10_000 },
}
const KEEP_IN_DEPLOYER_LAMPORTS = 0.2 * LAMPORTS_PER_SOL

async function topUpSol(to: PublicKey, targetSol: number): Promise<void> {
  const need = targetSol * LAMPORTS_PER_SOL - (await connection.getBalance(to))
  if (need <= 0) return
  const available = (await connection.getBalance(deployer.publicKey)) - KEEP_IN_DEPLOYER_LAMPORTS
  if (available < need) {
    throw new Error(
      `Deployer ${deployer.publicKey.toBase58()} has ${sol(available)} SOL spare but ${sol(need)} SOL is needed. ` +
        `Get devnet SOL at https://faucet.solana.com and re-run.`,
    )
  }
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: to, lamports: need }))
  await sendAndConfirmTransaction(connection, tx, [deployer])
}

async function topUpHusdt(owner: PublicKey, target: number): Promise<number> {
  const ata = await getOrCreateAssociatedTokenAccount(connection, deployer, mint, owner)
  const have = Number(ata.amount) / 10 ** HUSDT_DECIMALS
  if (have < target) await mintTo(connection, deployer, mint, ata.address, deployer, BigInt(Math.round((target - have) * 10 ** HUSDT_DECIMALS)))
  return Math.max(have, target)
}

async function setup(name: 'bot' | 'faucet', file: string, envKey: string, target: { sol: number; husdt: number }): Promise<Keypair> {
  const { keypair, created } = loadOrCreateKeypair(file)
  setEnvValue(BACKEND_ENV, envKey, bs58.encode(keypair.secretKey)) // written, never printed
  await topUpSol(keypair.publicKey, target.sol)
  const husdt = await topUpHusdt(keypair.publicKey, target.husdt)
  const lamports = await connection.getBalance(keypair.publicKey)
  console.log(`${name.padEnd(7)} ${keypair.publicKey.toBase58()}  ${sol(lamports)} SOL  ${husdt.toLocaleString('en-US')} hUSDT${created ? '  (new wallet)' : ''}`)
  return keypair
}

console.log(`hUSDT mint: ${mint.toBase58()}`)
console.log(`deployer:   ${deployer.publicKey.toBase58()}  ${sol(await connection.getBalance(deployer.publicKey))} SOL`)
await setup('faucet', FAUCET_KEY_PATH, 'FAUCET_SECRET_KEY', TARGETS.faucet)
await setup('bot', BOT_KEY_PATH, 'BOT_SECRET_KEY', TARGETS.bot)

// The mint address is public, so it also goes to the app's env.
setEnvValue(BACKEND_ENV, 'TEST_MINT', mint.toBase58())
setEnvValue(APP_ENV, 'EXPO_PUBLIC_TEST_MINT', mint.toBase58())
console.log('Wrote BOT_SECRET_KEY, FAUCET_SECRET_KEY and TEST_MINT to backend/.env, and EXPO_PUBLIC_TEST_MINT to app/.env (both git-ignored).')
