import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoingeckoAttribution } from '@/components/coingecko-attribution'
import { useTradeChecks } from '@/features/trade/use-trade-checks'
import { MINT_RE, Quote, RiskResult, VerifyResult } from '@/utils/api'

const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
// Demo shortcuts: a real mainnet look-alike (symbol USDT, wrong mint) and a young, unlisted long-tail token.
const FAKE_USDT = 'HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb'
const LONG_TAIL = '4nudep46jxo3zfFX17dtVGDSrw2PGGHuVioxXLbypump'

const GREEN = '#1b6b30'
const RED = '#b3261e'
const AMBER = '#8a5a00'

const grouped = (n: number, digits = 0) => n.toFixed(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const naira = (n: number) => `₦${grouped(n)}`

export function NewTradeScreen() {
  const [source, setSource] = useState<'usdt' | 'custom'>('usdt')
  const [pasted, setPasted] = useState('')
  const [amountText, setAmountText] = useState('100')
  const [understood, setUnderstood] = useState(false)
  const [lockNote, setLockNote] = useState<string | null>(null)

  const mint = source === 'usdt' ? USDT_MINT : pasted.trim()
  const validMint = MINT_RE.test(mint) ? mint : null
  const amountNum = Number(amountText)
  const validAmount = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : null

  const { verify, quote, risk } = useTradeChecks(validMint, validAmount)

  // A new token means a fresh decision about the "I understand" tick.
  useEffect(() => {
    setUnderstood(false)
    setLockNote(null)
  }, [validMint])

  const status = verify.data?.status
  const lockDisabledReason = useMemo(() => {
    if (!validMint) return 'Choose a token'
    if (!validAmount) return 'Enter an amount'
    if (verify.isPending) return 'Checking the token…'
    if (verify.isError || !status) return 'Could not check the token'
    if (status === 'IMPOSTER') return 'Blocked: this is not the real coin'
    if (status === 'UNLISTED' && !understood) return 'Tick "I understand" to continue'
    return null
  }, [validMint, validAmount, verify.isPending, verify.isError, status, understood])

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
                <Text style={{ color: RED }}>That is not a valid Solana address</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ color: '#5f6368' }}>Demo:</Text>
                <DemoLink label="fake USDT" onPress={() => setPasted(FAKE_USDT)} />
                <DemoLink label="unlisted long-tail token" onPress={() => setPasted(LONG_TAIL)} />
              </View>
            </>
          ) : null}
          <Text style={{ fontWeight: '600', marginTop: 4 }}>Amount (tokens)</Text>
          <TextInput inputMode="decimal" onChangeText={setAmountText} style={inputStyle} value={amountText} />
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

        <Pressable
          accessibilityState={{ disabled: !!lockDisabledReason }}
          disabled={!!lockDisabledReason}
          onPress={() =>
            setLockNote('Escrow locking arrives with the on-chain program (next phase). Nothing was locked.')
          }
          style={{
            alignItems: 'center',
            backgroundColor: lockDisabledReason ? '#c8c8c8' : '#2196f3',
            borderRadius: 4,
            padding: 14,
          }}
        >
          <Text style={{ color: lockDisabledReason ? '#6b6b6b' : '#fff', fontWeight: '700' }}>LOCK</Text>
        </Pressable>
        {lockDisabledReason ? (
          <Text style={{ color: status === 'IMPOSTER' ? RED : '#5f6368', textAlign: 'center' }}>
            {lockDisabledReason}
          </Text>
        ) : null}
        {lockNote ? <Text style={{ color: AMBER, textAlign: 'center' }}>{lockNote}</Text> : null}

        <CoingeckoAttribution />
      </ScrollView>
    </SafeAreaView>
  )
}

type Q<T> = { data: T | undefined; isPending: boolean; isError: boolean; error: Error | null }

function VerifyBadge({ query }: { query: Q<VerifyResult> }) {
  if (query.isPending) return <Loading label="Checking this is the real coin…" />
  if (query.isError || !query.data) return <ErrorCard what="the real-coin check" error={query.error} />
  const { status, message } = query.data
  const look = {
    VERIFIED: { color: GREEN, bg: '#e6f4ea', label: 'Verified', icon: '✓' },
    IMPOSTER: { color: RED, bg: '#fce8e6', label: 'Imposter', icon: '✕' },
    UNLISTED: { color: AMBER, bg: '#fef7e0', label: 'Unlisted', icon: '!' },
  }[status]
  return (
    <View
      style={{
        backgroundColor: look.bg,
        borderColor: look.color,
        borderRadius: 6,
        borderWidth: 1,
        gap: 4,
        padding: 12,
      }}
    >
      <Text style={{ color: look.color, fontSize: 18, fontWeight: '700' }}>
        {look.icon} {look.label}
      </Text>
      <Text style={{ color: look.color }}>{message}</Text>
    </View>
  )
}

function QuoteCard({ query }: { query: Q<Quote> }) {
  if (query.isPending) return <Loading label="Getting the naira rate…" />
  if (query.isError || !query.data) return <ErrorCard what="the naira rate" error={query.error} />
  const q = query.data
  const r = q.sevenDay
  return (
    <Card title="Naira rate">
      <Text style={{ fontSize: 26, fontWeight: '700' }}>{naira(q.nairaMid)}</Text>
      <Text>
        Fair band {naira(q.band.low)} – {naira(q.band.high)} (±{(q.band.pct * 100).toFixed(1)}%)
      </Text>
      <Text style={{ color: '#5f6368' }}>
        {grouped(q.amount, q.amount % 1 ? 2 : 0)} tokens × ${q.priceUsd.toPrecision(4)} × ₦{grouped(q.ngnPerUsd, 2)} per
        $1
      </Text>
      {r ? (
        <View style={{ gap: 4, marginTop: 6 }}>
          <Text style={{ fontWeight: '600' }}>Today vs the last 7 days (₦ per $1)</Text>
          <View style={{ backgroundColor: '#e0e0e0', borderRadius: 4, height: 8, justifyContent: 'center' }}>
            <View
              style={{
                backgroundColor: '#2196f3',
                borderColor: '#fff',
                borderRadius: 7,
                borderWidth: 2,
                height: 14,
                left: `${Math.round(r.position * 100)}%`,
                marginLeft: -7,
                position: 'absolute',
                width: 14,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text>Low ₦{grouped(r.low, 0)}</Text>
            <Text>High ₦{grouped(r.high, 0)}</Text>
          </View>
          <Text style={{ color: '#5f6368' }}>
            Today ₦{grouped(r.current, 0)}, {Math.round(r.position * 100)}% of the way up the range.
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

function RiskCard({ query }: { query: Q<RiskResult> }) {
  if (query.isPending) return <Loading label="Scoring the risk…" />
  if (query.isError || !query.data) return <ErrorCard what="the risk score" error={query.error} />
  const r = query.data
  const color = r.level === 'Low' ? GREEN : r.level === 'Medium' ? AMBER : RED
  return (
    <Card title="Risk">
      <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8 }}>
        <Text style={{ color, fontSize: 32, fontWeight: '700' }}>{r.score}</Text>
        <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{r.level} risk</Text>
        <Text style={{ color: '#5f6368' }}>/ 100</Text>
      </View>
      {r.reasons.length === 0 ? (
        <Text>No red flags found.</Text>
      ) : (
        r.reasons.map((reason) => <Text key={reason}>• {reason}</Text>)
      )}
      {r.missing.length > 0 ? <Text style={{ color: '#5f6368' }}>Couldn’t check: {r.missing.join(', ')}.</Text> : null}
    </Card>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View
      style={{ backgroundColor: '#fff', borderColor: '#d1d1d1', borderRadius: 6, borderWidth: 1, gap: 6, padding: 12 }}
    >
      <Text style={{ color: '#5f6368', fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>{title}</Text>
      {children}
    </View>
  )
}

function Loading({ label }: { label: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, padding: 12 }}>
      <ActivityIndicator />
      <Text style={{ color: '#5f6368' }}>{label}</Text>
    </View>
  )
}

function ErrorCard({ what, error }: { what: string; error: Error | null }) {
  return (
    <View style={{ backgroundColor: '#fce8e6', borderRadius: 6, padding: 12 }}>
      <Text style={{ color: RED }}>
        Couldn’t load {what}. {error?.message ?? ''}
      </Text>
    </View>
  )
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: selected ? '#2196f3' : '#fff',
        borderColor: '#2196f3',
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 6,
      }}
    >
      <Text style={{ color: selected ? '#fff' : '#2196f3', fontWeight: '600' }}>{label}</Text>
    </Pressable>
  )
}

function DemoLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={{ color: '#2196f3', textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  )
}

const inputStyle = {
  backgroundColor: '#fff',
  borderColor: '#b0b0b0',
  borderRadius: 4,
  borderWidth: 1,
  padding: 10,
} as const
