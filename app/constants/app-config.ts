import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'Handshake'
  static uri = 'https://example.com'
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: process.env.EXPO_PUBLIC_RPC_URL || clusterApiUrl('devnet'),
    },
  ]
}
