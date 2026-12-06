import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppActionButton } from '@/components/app-action-button'
import { short } from '@/utils/format'
import { verifySignedMessage } from '@/utils/verify-signed-message'

export function AccountFeatureSignMessage({ address }: { address: PublicKey }) {
  const { signMessages } = useMobileWallet()

  return (
    <AppActionButton
      onPress={async () => {
        const message = new TextEncoder().encode(
          `handshake:test:${address.toString()}:${Math.floor(Date.now() / 1000)}`,
        )
        const signed = await signMessages(message)
        const signature = verifySignedMessage({ message, publicKey: address.toBytes(), signed })
        return { description: short(signature), status: 'success', title: 'Wallet confirmed the message' } as const
      }}
      title="Confirm a test message"
    />
  )
}
