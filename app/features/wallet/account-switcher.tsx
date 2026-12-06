import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { View } from 'react-native'
import { Choices } from '@/components/ds/choice'
import { T } from '@/components/ds/text'
import { space } from '@/theme'
import { short } from '@/utils/format'

/**
 * Shown when the wallet authorized more than one account (Fake Wallet: "Authorize x3").
 * Picking one makes it the account that signs, so one phone can play both sides of a trade.
 */
export function AccountSwitcher() {
  const { account, accounts, store } = useMobileWallet()
  if (!account || !accounts || accounts.length < 2) return null

  return (
    <View style={{ gap: space[2] }}>
      <T color="ink-muted" v="label">
        Choose a wallet account
      </T>
      <Choices
        mono
        onChange={(id) => {
          const selectedAccount = accounts.find((a) => a.addressBase64 === id)
          const authToken = store.$authToken.get()
          if (selectedAccount && authToken) void store.persist({ accounts, authToken, selectedAccount })
        }}
        options={accounts.map((a) => ({ value: a.addressBase64, label: short(a.address.toBase58()) }))}
        value={account.addressBase64}
      />
    </View>
  )
}
