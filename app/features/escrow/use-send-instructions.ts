import { Transaction, TransactionInstruction } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { explainFailure } from './escrow-client'

const CONFIRM_TIMEOUT_MS = 60_000
const STATUS_TIMEOUT_MS = 8_000

/** A request that never answers (a dropped connection after the wallet hands back) counts as no answer. */
const orNull = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([promise.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))])

/**
 * Dry-runs the transaction (so failures are explained before the wallet opens), asks the wallet to
 * sign and send it through Mobile Wallet Adapter, then waits until the cluster has confirmed it.
 */
export function useSendInstructions() {
  const { account, connection, signAndSendTransactions } = useMobileWallet()

  return async function send(instructions: TransactionInstruction[], onSent?: (signature: string) => Promise<void>) {
    if (!account) throw new Error('Connect a wallet first.')
    const { context, value } = await connection.getLatestBlockhashAndContext('confirmed')
    const transaction = new Transaction({
      blockhash: value.blockhash,
      lastValidBlockHeight: value.lastValidBlockHeight,
      feePayer: account.address,
    }).add(...instructions)

    const dryRun = await connection.simulateTransaction(transaction)
    if (dryRun.value.err) throw new Error(explainFailure(dryRun.value.logs, dryRun.value.err))

    const signature = await signAndSendTransactions(transaction, context.slot)
    await onSent?.(signature)

    // Polled rather than subscribed: websockets drop easily on phones coming back from the wallet.
    const deadline = Date.now() + CONFIRM_TIMEOUT_MS
    while (Date.now() < deadline) {
      const status = (await orNull(connection.getSignatureStatuses([signature]), STATUS_TIMEOUT_MS))?.value[0]
      if (status?.err) throw new Error(`The transaction failed on chain: ${JSON.stringify(status.err)}`)
      if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return signature
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    throw new Error('Sent, but devnet has not confirmed it yet. Check the trade again in a moment.')
  }
}
