import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import { NetworkProvider } from '@/features/network/network-provider'
import { MobileWalletProvider } from '@wallet-ui/react-native-web3js'
import { useNetwork } from '@/features/network/use-network'
import { AppConfig } from '@/constants/app-config'
import { authorizationCache } from '@/features/wallet/authorization-cache'

const identity = { name: AppConfig.name }
const queryClient = new QueryClient()

// Polling stops while the app is behind the wallet or another app, where Android blocks its network.
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener('change', (state) => setFocused(state === 'active'))
  return () => subscription.remove()
})

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider>
        <SolanaNetworkProvider>{children}</SolanaNetworkProvider>
      </NetworkProvider>
    </QueryClientProvider>
  )
}

// We have this SolanaNetworkProvider because of the network switching logic.
// If you only connect to a single network, use MobileWalletProvider directly.
function SolanaNetworkProvider({ children }: PropsWithChildren) {
  const { selectedNetwork } = useNetwork()
  return (
    <MobileWalletProvider
      cache={authorizationCache}
      chain={selectedNetwork.id}
      endpoint={selectedNetwork.url}
      identity={identity}
    >
      {children}
    </MobileWalletProvider>
  )
}
