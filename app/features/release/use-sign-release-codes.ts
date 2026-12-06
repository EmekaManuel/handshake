import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import bs58 from 'bs58'
import type { Trade } from '@/features/escrow/escrow-client'
import { verifySignedMessage } from '@/utils/verify-signed-message'
import { encodeReleasePayload, releaseMessage } from './release-qr'

export function useSignReleaseCodes(trade: Pick<Trade, 'address' | 'buyer'>) {
  const { signMessages } = useMobileWallet()
  return async (times: number[]) => {
    const publicKey = new PublicKey(trade.buyer).toBytes()
    const messages = times.map((ts) => releaseMessage(trade.address, ts))
    const signed = await signMessages(messages)
    return times.map((ts, i) => {
      const signature = bs58.decode(verifySignedMessage({ message: messages[i]!, publicKey, signed: signed[i]! }))
      return { ts, text: encodeReleasePayload({ trade: trade.address, buyer: trade.buyer, ts, signature }) }
    })
  }
}
