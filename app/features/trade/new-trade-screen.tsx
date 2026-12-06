import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { QrScanner } from '@/components/qr-scanner'
import { Button } from '@/components/ds/button'
import { Card, Note } from '@/components/ds/card'
import { Choices } from '@/components/ds/choice'
import { Screen } from '@/components/ds/screen'
import { T } from '@/components/ds/text'
import { TextField } from '@/components/ds/text-field'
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
import { space, useTheme } from '@/theme'
import { MINT_RE } from '@/utils/api'
import { short } from '@/utils/format'
import { SKR_MINT, USDT_MINT } from '@/utils/mints'
import { parseWalletAddress } from '@/utils/solana-address'
import { formatError } from '@/utils/format-error'

// Demo shortcuts: a real mainnet look-alike (symbol USDT, wrong mint) and a young, unlisted long-tail token.
const FAKE_USDT = 'HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb'
const LONG_TAIL = '3ZLekZYq2qkZiSpnSvabjit34tUkjSwD1JFuW9as9wBG'

// The program allows 5 minutes to 24 hours.
const EXPIRIES = [
  { value: 300, label: '5 min', words: '5 minutes' },
  { value: 1800, label: '30 min', words: '30 minutes' },
  { value: 3600, label: '1 hour', words: '1 hour' },
  { value: 86_400, label: '24 hours', words: '24 hours' },
]

export function NewTradeScreen() {
  const router = useRouter()
  const { c } = useTheme()
  const { account, connection } = useMobileWallet()
  const send = useSendInstructions()
  const refresh = useRefreshChain()

  const [source, setSource] = useState<'usdt' | 'skr' | 'custom'>('usdt')
  const [pasted, setPasted] = useState('')
  const [amountText, setAmountText] = useState('25')
  const [buyerText, setBuyerText] = useState('')
  const [scanning, setScanning] = useState(false)
  const [expirySecs, setExpirySecs] = useState(1800)
  const [understood, setUnderstood] = useState(false)
  const [sentTrade, setSentTrade] = useState<string | null>(null)

  const mint = source === 'usdt' ? USDT_MINT : source === 'skr' ? SKR_MINT : pasted.trim()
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

  const symbol = verify.data?.tokenSymbol ?? verify.data?.symbol?.toUpperCase() ?? 'token'
  const expiry = EXPIRIES.find((e) => e.value === expirySecs)!.words
  const lockTitle =
    units === null ? 'Lock tokens in escrow' : `Lock ${amountText.trim()} ${TEST_TOKEN_SYMBOL} in escrow`

  return (
    <>
      <Screen
        actions={
          seller ? (
            <>
              <Button
                disabled={!!blocked}
                icon="lock"
                loading={lock.isPending}
                onPress={() => lock.mutate()}
                title={lockTitle}
              />
              <T center color={status === 'IMPOSTER' ? 'alarm-ink' : 'ink-muted'} v="body-sm">
                {blocked ?? `Returns to you after ${expiry} if not released.`}
              </T>
            </>
          ) : (
            <AccountFeatureConnect />
          )
        }
        title="New trade"
      >
        <View style={{ gap: space[2] }}>
          <T v="label">Token CoinGecko checks and prices</T>
          <Choices
            onChange={setSource}
            options={[
              { value: 'usdt', label: 'USDT' },
              { value: 'skr', label: 'SKR' },
              { value: 'custom', label: 'Paste a mint' },
            ]}
            value={source}
          />
        </View>
        {source === 'custom' ? (
          <View style={{ gap: space[2] }}>
            <TextField
              error={pasted.length > 0 && !validMint ? 'Paste a full Solana address (32–44 characters).' : undefined}
              label="Mainnet mint address"
              mono
              onChangeText={setPasted}
              placeholder="Paste a mint"
              value={pasted}
            />
            <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
              <T color="ink-muted" v="body-sm">
                Demo:
              </T>
              <Demo label="Fake USDT" onPress={() => setPasted(FAKE_USDT)} />
              <Demo label="Unlisted token" onPress={() => setPasted(LONG_TAIL)} />
            </View>
          </View>
        ) : null}
        <TextField
          error={amountText.length > 0 && units === null ? 'Enter an amount above zero.' : undefined}
          helper={
            mint === SKR_MINT
              ? `CoinGecko checks and prices mainnet SKR. This devnet trade locks test ${TEST_TOKEN_SYMBOL}. Trading SKR itself requires mainnet.`
              : `Devnet demo: the escrow locks test ${TEST_TOKEN_SYMBOL}. CoinGecko checks and prices the mainnet token above.`
          }
          inputMode="decimal"
          label="You sell"
          onChangeText={setAmountText}
          suffix={TEST_TOKEN_SYMBOL}
          value={amountText}
        />

        {validMint ? (
          <>
            <VerifyBadge query={verify} />
            {/* A rate or a "fair band" beside a blocked copy would make it look tradeable. */}
            {status === 'IMPOSTER' ? null : <QuoteCard query={quote} symbol={symbol} />}
            <RiskCard mint={validMint} query={risk} symbol={symbol} />
          </>
        ) : null}

        {status === 'UNLISTED' ? (
          <Card>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
              <Switch
                accessibilityLabel="I understand the risk"
                onValueChange={setUnderstood}
                thumbColor={understood ? c.brand : c.surface}
                trackColor={{ false: c['line-strong'], true: c['brand-soft'] }}
                value={understood}
              />
              <T style={{ flex: 1 }} v="body-sm">
                I understand CoinGecko doesn’t list this token and I’m trading at my own risk.
              </T>
            </View>
          </Card>
        ) : null}

        <TextField
          error={
            buyerText.length > 0 && !buyer
              ? 'Paste a full Solana address (32–44 characters).'
              : buyer && buyer === seller
                ? 'The buyer must be a different wallet from yours.'
                : undefined
          }
          helper={seller ? `You are selling from ${short(seller)}.` : undefined}
          label="Buyer’s wallet address"
          mono
          onChangeText={setBuyerText}
          placeholder="Paste or scan"
          value={buyerText}
        />
        <Button
          icon="scan"
          onPress={() => setScanning(true)}
          size="md"
          title="Scan the buyer’s code"
          variant="secondary"
        />
        <View style={{ gap: space[2] }}>
          <T v="label">Expires after</T>
          <Choices onChange={setExpirySecs} options={EXPIRIES} value={expirySecs} />
        </View>

        {buyer && buyer !== seller ? <TrustCard address={buyer} role="Buyer" /> : null}

        {lock.error ? <Note tone="alarm">{formatError(lock.error)}</Note> : null}
        {lock.error && sentTrade ? (
          <Button
            onPress={() => router.replace({ pathname: '/trade/[pda]', params: { pda: sentTrade } })}
            size="md"
            title="Check that trade"
            variant="secondary"
          />
        ) : null}
      </Screen>
      <QrScanner
        onClose={() => setScanning(false)}
        onScanned={(data) => {
          setBuyerText(parseWalletAddress(data) ?? data)
          setScanning(false)
        }}
        title="Scan the buyer’s address code"
        visible={scanning}
      />
    </>
  )
}

function Demo({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress}>
      <T style={{ textDecorationLine: 'underline' }} v="body-sm">
        {label}
      </T>
    </Pressable>
  )
}
