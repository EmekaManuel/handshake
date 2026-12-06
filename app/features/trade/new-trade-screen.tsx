import { PublicKey } from '@solana/web3.js'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { QrScanner } from '@/components/qr-scanner'
import { Button } from '@/components/ds/button'
import { Card, Problem } from '@/components/ds/card'
import { Choices } from '@/components/ds/choice'
import { Screen } from '@/components/ds/screen'
import { T } from '@/components/ds/text'
import { TextField } from '@/components/ds/text-field'
import { TestMoneyInfo } from '@/features/wallet/test-money-info'
import { VerifyBadge } from '@/components/verify-badge'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { toBaseUnits } from '@/features/escrow/amounts'
import { WSOL_MINT, escrowToken, lockMintFor } from '@/features/escrow/escrow-token'
import { buildLock } from '@/features/escrow/escrow-client'
import { saveTradeRecord } from '@/features/escrow/trade-records'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { useRefreshChain } from '@/features/escrow/use-trades'
import { QuoteCard, RiskCard } from '@/features/trade/check-cards'
import { CoinPicker, PASTE } from '@/features/trade/coin-picker'
import { TrustCard } from '@/features/trade/trust-card'
import { useTradeChecks } from '@/features/trade/use-trade-checks'
import { space, useTheme } from '@/theme'
import { MINT_RE } from '@/utils/api'
import { short } from '@/utils/format'
import { USDT_MINT } from '@/utils/mints'
import { parseWalletAddress } from '@/utils/solana-address'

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

  const [choice, setChoice] = useState<string>(USDT_MINT)
  const [pasted, setPasted] = useState('')
  const [amountText, setAmountText] = useState('25')
  const [buyerText, setBuyerText] = useState('')
  const [scanning, setScanning] = useState(false)
  const [expirySecs, setExpirySecs] = useState(1800)
  const [understood, setUnderstood] = useState(false)
  const [sentTrade, setSentTrade] = useState<string | null>(null)

  const mint = choice === PASTE ? pasted.trim() : choice
  const validMint = MINT_RE.test(mint) ? mint : null
  // The coin that is really locked: practice money, or wrapped SOL when the seller picks SOL.
  const lockMint = validMint ? lockMintFor(validMint) : null
  const locked = lockMint ? escrowToken(lockMint) : null
  const lockSymbol = locked?.symbol ?? 'coins'
  const units = toBaseUnits(amountText, locked?.decimals ?? 6)
  const amount = units === null ? null : Number(amountText)
  const buyer = parseWalletAddress(buyerText)
  const seller = account?.address.toBase58()

  const { verify, quote, risk } = useTradeChecks(validMint, amount)

  // A new token means a fresh decision about the "I understand" tick.
  useEffect(() => setUnderstood(false), [validMint])

  const status = verify.data?.status
  const blocked = lockBlocker()

  function lockBlocker(): string | null {
    if (!validMint) return 'Choose a coin'
    if (units === null) return 'Enter an amount above zero'
    if (verify.isPending) return 'Checking the coin…'
    if (!status) return 'Couldn’t verify this coin. Retry or choose another.'
    if (status === 'IMPOSTER') return 'This coin is fake. Ask for the real one.'
    if (status === 'UNLISTED' && !understood) return 'Tick “I understand” if you know this coin well.'
    if (quote.isPending) return 'Getting the naira rate…'
    if (!quote.data) return 'No naira rate. Retry or choose another coin.'
    if (quote.data.sellability?.level === 'block') return 'This amount is too big for this coin. Lower the amount.'
    if (risk.isPending) return 'Checking the coin’s risk…'
    if (!risk.data) return 'Couldn’t check the risk. Retry or choose another coin.'
    if (!seller) return 'Connect your wallet'
    if (!buyer) return 'Add the buyer’s wallet address'
    if (buyer === seller) return 'Use the buyer’s wallet address instead of your own'
    return null
  }

  const lock = useMutation({
    mutationFn: async () => {
      if (blocked || !seller || !buyer || !validMint || !lockMint || units === null || !quote.data)
        throw new Error(blocked ?? 'Not ready')
      const agreedNgnPerToken = quote.data.ngnPerToken
      // The watchdog compares against the token as it is at the moment of locking.
      const fresh = await risk.refetch({ throwOnError: true })
      const baseline = fresh.data!.baseline
      const { trade, instructions } = await buildLock({
        connection,
        seller: new PublicKey(seller),
        buyer: new PublicKey(buyer),
        mint: new PublicKey(lockMint!),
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
  const lockTitle = units === null ? 'Lock coins safely' : `Lock ${amountText.trim()} ${lockSymbol} safely`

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
                {blocked ?? `After ${expiry}, you can take back coins that still haven’t been sent.`}
              </T>
            </>
          ) : (
            <AccountFeatureConnect />
          )
        }
        title="New trade"
      >
        <View style={{ gap: space[2] }}>
          <T v="label">Coin you’re selling</T>
          <CoinPicker
            onChange={(next) => {
              setChoice(next)
              // SOL is counted in small amounts; the others in tens.
              setAmountText(next === WSOL_MINT ? '0.01' : '25')
            }}
            seller={seller}
            value={choice}
          />
        </View>
        {choice === PASTE ? (
          <View style={{ gap: space[2] }}>
            <TextField
              error={
                pasted.length > 0 && !validMint
                  ? 'Copy the full coin address from CoinGecko and paste it here.'
                  : undefined
              }
              label="Coin address"
              mono
              onChangeText={setPasted}
              placeholder="Paste a coin address"
              shortenAddress={!!validMint}
              value={pasted}
            />
            <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
              <T color="ink-muted" v="body-sm">
                Examples
              </T>
              <Demo label="Fake USDT" onPress={() => setPasted(FAKE_USDT)} />
              <Demo label="Unlisted coin" onPress={() => setPasted(LONG_TAIL)} />
            </View>
          </View>
        ) : null}
        <TextField
          error={amountText.length > 0 && units === null ? 'Enter an amount above zero.' : undefined}
          helper={
            validMint === WSOL_MINT
              ? 'You lock test SOL. CoinGecko prices real SOL.'
              : 'You lock test money. CoinGecko prices the coin you picked.'
          }
          inputMode="decimal"
          label="You sell"
          onChangeText={setAmountText}
          suffix={lockSymbol}
          suffixAccessory={locked ? <TestMoneyInfo symbol={lockSymbol} /> : undefined}
          value={amountText}
        />

        {validMint ? (
          <>
            <VerifyBadge query={verify} />
            {/* A rate or a "fair band" beside a blocked copy would make it look tradeable. */}
            {status === 'IMPOSTER' ? null : <QuoteCard query={quote} symbol={symbol} />}
            <RiskCard mint={validMint} query={risk} sellability={quote.data?.sellability} symbol={symbol} />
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
                I understand. I know this coin and want to continue.
              </T>
            </View>
          </Card>
        ) : null}

        <TextField
          error={
            buyerText.length > 0 && !buyer
              ? 'Ask the buyer for their wallet address or scan their code.'
              : buyer && buyer === seller
                ? 'Use the buyer’s wallet address instead of your own.'
                : undefined
          }
          helper={seller ? `You’re selling from ${short(seller)}.` : undefined}
          label="Buyer’s wallet address"
          mono
          onChangeText={setBuyerText}
          placeholder="Paste or scan"
          shortenAddress={!!buyer}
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
          <T v="label">Take coins back after</T>
          <Choices onChange={setExpirySecs} options={EXPIRIES} value={expirySecs} />
        </View>

        {buyer && buyer !== seller ? <TrustCard address={buyer} role="Buyer" /> : null}

        {lock.error ? (
          <Problem error={lock.error} onRetry={sentTrade || blocked ? undefined : () => lock.mutate()} />
        ) : null}
        {lock.error && sentTrade ? (
          <Button
            onPress={() => router.replace({ pathname: '/trade/[pda]', params: { pda: sentTrade } })}
            size="md"
            title="Check trade"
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
        title="Scan the buyer’s wallet code"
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
