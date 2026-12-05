import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoingeckoAttribution } from '@/components/coingecko-attribution'
import { QrScanner } from '@/components/qr-scanner'
import { Card, Chip, PrimaryButton, TextLink, colors, inputStyle } from '@/components/ui'
import { VerifyBadge } from '@/components/verify-badge'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { toBaseUnits } from '@/features/escrow/amounts'
import { TEST_MINT, TEST_TOKEN_DECIMALS, TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { buildLock } from '@/features/escrow/escrow-client'
import { saveTradeRecord } from '@/features/escrow/trade-records'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { QuoteCard, RiskCard } from '@/features/trade/check-cards'
import { TrustCard } from '@/features/trade/trust-card'
import { useTradeChecks } from '@/features/trade/use-trade-checks'
import { MINT_RE } from '@/utils/api'
import { short } from '@/utils/format'
import { parseWalletAddress } from '@/utils/solana-address'

const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
// Demo shortcuts: a real mainnet look-alike (symbol USDT, wrong mint) and a young, unlisted long-tail token.
const FAKE_USDT = 'HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb'
const LONG_TAIL = '4nudep46jxo3zfFX17dtVGDSrw2PGGHuVioxXLbypump'

// The program allows 5 minutes to 24 hours.
const EXPIRIES = [
  { label: '5 min', secs: 300 },
  { label: '30 min', secs: 1800 },
  { label: '1 hour', secs: 3600 },
  { label: '24 hours', secs: 86_400 },
]

export function NewTradeScreen() {
  const router = useRouter()
  const { account, connection } = useMobileWallet()
  const send = useSendInstructions()
  const refresh = useRefreshChain()

  const [source, setSource] = useState<'usdt' | 'custom'>('usdt')
  const [pasted, setPasted] = useState('')
  const [amountText, setAmountText] = useState('25')
  const [buyerText, setBuyerText] = useState('')
  const [scanning, setScanning] = useState(false)
  const [expirySecs, setExpirySecs] = useState(1800)
  const [understood, setUnderstood] = useState(false)
  const [sentTrade, setSentTrade] = useState<string | null>(null)

  const mint = source === 'usdt' ? USDT_MINT : pasted.trim()
  const validMint = MINT_RE.test(mint) ? mint : null
  const units = toBaseUnits(amountText, TEST_TOKEN_DECIMALS)
  const amount = units === null ? null : Number(amountText)
  const buyer = parseWalletAddress(buyerText)
  const seller = account?.address.toBase58()

  const { verify, quote, risk } = useTradeChecks(validMint, amount)

  // A new token means a fresh decision about the "I understand" tick.
  useEffect(() => setUnderstood(false), [validMint])

  const status = verify.data?.status
  const blocked = lockBlocker()

  function lockBlocker(): string | null {
    if (!validMint) return 'Choose a token'
    if (units === null) return 'Enter an amount'
    if (verify.isPending) return 'Checking the token…'
    if (!status) return 'Could not check the token'
    if (status === 'IMPOSTER') return 'Blocked: this is not the real coin'
    if (status === 'UNLISTED' && !understood) return 'Tick "I understand" to continue'
    if (quote.isPending) return 'Getting the naira rate…'
    if (!quote.data) return 'No naira rate, so there is nothing to agree on'
    if (risk.isPending) return 'Scoring the risk…'
    if (!risk.data) return 'No risk score, so the deal cannot be watched'
    if (!seller) return 'Connect your wallet'
    if (!buyer) return 'Add the buyer’s wallet address'
    if (buyer === seller) return 'The buyer must be a different wallet from yours'
    return null
  }

  const lock = useMutation({
    mutationFn: async () => {
      if (blocked || !seller || !buyer || !validMint || units === null || !quote.data)
        throw new Error(blocked ?? 'Not ready')
      const agreedNgnPerToken = quote.data.ngnPerToken
      // The watchdog compares against the token as it is at the moment of locking.
      const fresh = await risk.refetch({ throwOnError: true })
      const baseline = fresh.data!.baseline
      const { trade, instructions } = await buildLock({
        connection,
        seller: new PublicKey(seller),
        buyer: new PublicKey(buyer),
        mint: new PublicKey(TEST_MINT),
        amount: units,
        expirySecs,
        memo: { ref: validMint, ngnPerToken: agreedNgnPerToken },
      })
      const address = trade.toBase58()
      await send(instructions, async (signature) => {
        setSentTrade(address)
        await saveTradeRecord({
          trade: address,
          ref: validMint,
          agreedNgnPerToken,
          baseline,
          origin: 'lock',
          lockSignature: signature,
          savedAt: new Date().toISOString(),
        })
      })
      return address
    },
    onMutate: () => setSentTrade(null),
    onSuccess: (address) => router.replace({ pathname: '/trade/[pda]', params: { pda: address, invite: '1' } }),
    onSettled: () => void refresh(),
  })

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Card title="Token">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="USDT" selected={source === 'usdt'} onPress={() => setSource('usdt')} />
            <Chip label="Paste a mint" selected={source === 'custom'} onPress={() => setSource('custom')} />
          </View>
          {source === 'custom' ? (
            <>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setPasted}
                placeholder="Mainnet mint address"
                style={inputStyle}
                value={pasted}
              />
              {pasted.length > 0 && !validMint ? (
                <Text style={{ color: colors.red }}>That is not a valid Solana address</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ color: colors.grey }}>Demo:</Text>
                <TextLink label="fake USDT" onPress={() => setPasted(FAKE_USDT)} />
                <TextLink label="unlisted long-tail token" onPress={() => setPasted(LONG_TAIL)} />
              </View>
            </>
          ) : null}
          <Text style={{ fontWeight: '600', marginTop: 4 }}>Amount (tokens)</Text>
          <TextInput inputMode="decimal" onChangeText={setAmountText} style={inputStyle} value={amountText} />
          <Text style={{ color: colors.grey }}>
            Devnet demo: the escrow locks test {TEST_TOKEN_SYMBOL}. The token chosen above is the real mainnet token
            that CoinGecko checks and prices.
          </Text>
        </Card>

        {validMint ? (
          <>
            <VerifyBadge query={verify} />
            <QuoteCard query={quote} />
            <RiskCard query={risk} />
          </>
        ) : null}

        {status === 'UNLISTED' ? (
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
            <Switch onValueChange={setUnderstood} value={understood} />
            <Text style={{ flex: 1 }}>
              I understand CoinGecko doesn’t list this token and I’m trading at my own risk.
            </Text>
          </View>
        ) : null}

        <Card title="Buyer">
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setBuyerText}
            placeholder="Buyer’s wallet address"
            style={inputStyle}
            value={buyerText}
          />
          {buyerText.length > 0 && !buyer ? (
            <Text style={{ color: colors.red }}>That is not a wallet address</Text>
          ) : null}
          <TextLink label="Scan the buyer’s QR" onPress={() => setScanning(true)} />
          <Text style={{ fontWeight: '600', marginTop: 4 }}>Expires after</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EXPIRIES.map((e) => (
              <Chip
                key={e.secs}
                label={e.label}
                selected={expirySecs === e.secs}
                onPress={() => setExpirySecs(e.secs)}
              />
            ))}
          </View>
        </Card>

        {buyer && buyer !== seller ? <TrustCard address={buyer} role="Buyer" /> : null}

        {seller ? (
          <Text style={{ color: colors.grey, textAlign: 'center' }}>Selling from {short(seller)}</Text>
        ) : (
          <AccountFeatureConnect />
        )}
        <PrimaryButton busy={lock.isPending} disabled={!!blocked} onPress={() => lock.mutate()} title="Lock" />
        {blocked ? (
          <Text style={{ color: status === 'IMPOSTER' ? colors.red : colors.grey, textAlign: 'center' }}>
            {blocked}
          </Text>
        ) : null}
        {lock.error ? <Text style={{ color: colors.red, textAlign: 'center' }}>{lock.error.message}</Text> : null}
        {lock.error && sentTrade ? (
          <View style={{ alignItems: 'center' }}>
            <TextLink
              label="Check that trade"
              onPress={() => router.replace({ pathname: '/trade/[pda]', params: { pda: sentTrade } })}
            />
          </View>
        ) : null}

        <CoingeckoAttribution />
      </ScrollView>
      <QrScanner
        onClose={() => setScanning(false)}
        onScanned={(data) => {
          setBuyerText(parseWalletAddress(data) ?? data)
          setScanning(false)
        }}
        title="Scan the buyer’s address QR"
        visible={scanning}
      />
    </SafeAreaView>
  )
}
