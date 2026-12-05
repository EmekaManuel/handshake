import React from 'react'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppActionButton } from '@/components/app-action-button'

/** The screen's primary action until a wallet is connected. */
export function AccountFeatureConnect() {
  const { account, connect } = useMobileWallet()

  return (
    <AppActionButton
      disabled={!!account}
      onPress={async () => {
        await connect()
      }}
      size="lg"
      title="Connect wallet"
      variant="primary"
    />
  )
}
