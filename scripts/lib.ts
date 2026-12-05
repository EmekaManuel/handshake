import { Connection, Keypair, clusterApiUrl } from '@solana/web3.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Secret keys live here, outside the repo. Nothing in this folder is ever committed. */
export const KEY_DIR = path.join(os.homedir(), '.config', 'solana')
export const DEPLOYER_PATH = process.env.DEPLOYER_KEYPAIR ?? path.join(KEY_DIR, 'handshake-deployer.json')
export const MINT_KEY_PATH = path.join(KEY_DIR, 'handshake-hUSDT-mint-keypair.json')
export const BOT_KEY_PATH = path.join(KEY_DIR, 'handshake-bot-keypair.json')
export const FAUCET_KEY_PATH = path.join(KEY_DIR, 'handshake-faucet-keypair.json')

export const REPO_ROOT = path.resolve(import.meta.dirname, '..')
export const BACKEND_ENV = path.join(REPO_ROOT, 'backend', '.env')
export const APP_ENV = path.join(REPO_ROOT, 'app', '.env')

export const HUSDT_DECIMALS = 6
export const RPC_URL = process.env.SOLANA_RPC_URL || clusterApiUrl('devnet')

/** These scripts mint tokens and move SOL. They only ever run against devnet or a local validator. */
export function connect(): Connection {
  if (/mainnet/i.test(RPC_URL)) throw new Error('Refusing to run against mainnet. These scripts are for devnet only.')
  return new Connection(RPC_URL, 'confirmed')
}

export function loadKeypair(file: string): Keypair {
  if (!fs.existsSync(file)) throw new Error(`Keypair file not found: ${file}`)
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, 'utf8')) as number[]))
}

export function loadOrCreateKeypair(file: string): { keypair: Keypair; created: boolean } {
  if (fs.existsSync(file)) return { keypair: loadKeypair(file), created: false }
  const keypair = Keypair.generate()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(Array.from(keypair.secretKey)), { mode: 0o600 })
  return { keypair, created: true }
}

/** Sets KEY=value in a dotenv file, replacing an existing line or appending one. Creates the file if needed. */
export function setEnvValue(file: string, key: string, value: string): void {
  const line = `${key}=${value}`
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const re = new RegExp(`^${key}=.*$`, 'm')
  const next = re.test(current) ? current.replace(re, line) : current + (current && !current.endsWith('\n') ? '\n' : '') + line + '\n'
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, next, { mode: 0o600 })
}

export const sol = (lamports: number): string => (lamports / 1e9).toFixed(3)
