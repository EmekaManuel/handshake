import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Text, View } from 'react-native'
import { Chip, colors } from '@/components/ui'
import { short } from '@/utils/format'

/**
 * Shown when the wallet authorized more than one account (Fake Wallet: "Authorize x3").
 * Picking one makes it the account that signs, so one phone can play both sides of a trade.
 */
export function AccountSwitcher() {
  const { account, accounts, store } = useMobileWallet()
  if (!account || !accounts || accounts.length < 2) return null

  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.grey }}>Acting as</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {accounts.map((a) => (
          <Chip
            key={a.addressBase64}
            label={short(a.address.toBase58())}
            onPress={() => {
              const authToken = store.$authToken.get()
              if (authToken) void store.persist({ accounts, authToken, selectedAccount: a })
            }}
            selected={a.addressBase64 === account.addressBase64}
          />
        ))}
      </View>
    </View>
  )
}
