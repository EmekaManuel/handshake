// Creates the hUSDT test token (6 decimals) on devnet and prints its address.
// Safe to re-run: if the mint already exists it just prints it again.
import { createMint } from '@solana/spl-token'
import { HUSDT_DECIMALS, MINT_KEY_PATH, RPC_URL, connect, DEPLOYER_PATH, loadKeypair, loadOrCreateKeypair } from './lib'

const connection = connect()
const deployer = loadKeypair(DEPLOYER_PATH)
const { keypair: mint } = loadOrCreateKeypair(MINT_KEY_PATH)

console.log(`RPC:      ${RPC_URL}`)
console.log(`Deployer: ${deployer.publicKey.toBase58()}`)

if (await connection.getAccountInfo(mint.publicKey)) {
  console.log(`hUSDT already exists.`)
} else {
  await createMint(connection, deployer, deployer.publicKey, null, HUSDT_DECIMALS, mint)
  console.log(`Created hUSDT (${HUSDT_DECIMALS} decimals). Mint authority is the deployer.`)
}
console.log(`hUSDT mint: ${mint.publicKey.toBase58()}`)
