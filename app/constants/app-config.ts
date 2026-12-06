import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'Handshake'
  static uri = 'https://handshake-api-seven.vercel.app'
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Practice',
      url: process.env.EXPO_PUBLIC_RPC_URL || clusterApiUrl('devnet'),
    },
  ]
}
