import React, { useState } from 'react'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Button } from '@/components/ds/button'
import { Card } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import { AccountFeatureSignMessage } from '@/features/account/account-feature-sign-message'
import { AccountFeatureSignTransaction } from '@/features/account/account-feature-sign-transaction'
import { AccountFeatureSignIn } from '@/features/account/account-feature-sign-in'
import { AccountFeatureDisconnect } from '@/features/account/account-feature-disconnect'

/** The template's wallet checks, folded away: sign in, sign a message, send a transaction, disconnect. */
export function AccountFeatureIndex() {
  const { account } = useMobileWallet()
  const [open, setOpen] = useState(false)
  if (!account) return null

  return (
    <Card>
      <T v="headline">Wallet tools</T>
      {open ? (
        <>
          <AccountFeatureSignIn address={account.address} />
          <AccountFeatureSignMessage address={account.address} />
          <AccountFeatureSignTransaction address={account.address} />
          <AccountFeatureDisconnect />
        </>
      ) : null}
      <Button
        onPress={() => setOpen(!open)}
        size="md"
        title={open ? 'Hide wallet tools' : 'Show wallet tools'}
        variant="ghost"
      />
    </Card>
  )
}
