import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppActionButton } from '@/components/app-action-button'
import { short } from '@/utils/format'
import { AppConfig } from '@/constants/app-config'

export function AccountFeatureSignIn({ address }: { address: PublicKey }) {
  const { signIn } = useMobileWallet()

  return (
    <AppActionButton
      onPress={async () => {
        // Without a domain the library reads `window.location`, which a native app doesn't have.
        const domain = AppConfig.uri.replace('https://', '')
        await signIn({ address: address.toString(), domain, uri: AppConfig.uri })
        return { description: `Wallet ${short(address.toString())}`, status: 'success', title: 'Signed in' } as const
      }}
      title="Sign in with wallet"
    />
  )
}
