import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { Linking, ScrollView, Share, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoingeckoAttribution } from '@/components/coingecko-attribution'
import { QrCode } from '@/components/qr-code'
import { Card, ErrorBox, Loading, PrimaryButton, TextLink, colors } from '@/components/ui'
import { VerifyBadge } from '@/components/verify-badge'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { fromBaseUnits } from '@/features/escrow/amounts'
import { TEST_MINT, TEST_TOKEN_DECIMALS, TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { Outcome, Trade, buildCancel, buildReclaim } from '@/features/escrow/escrow-client'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { useRefreshChain, useTrade } from '@/features/escrow/use-trades'
import { TrustCard } from '@/features/trade/trust-card'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { AlarmHistory, WatchdogPanel } from '@/features/watchdog/watchdog-panel'
import { VerifyResult, apiGet } from '@/utils/api'
import { clock, nairaRate, nairaTotal, short, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'

type Status = 'locked' | 'expired' | Outcome

const statusLooks: Record<Status, { label: string; color: string; note: string }> = {
  locked: { label: 'Locked', color: colors.green, note: 'The tokens are held in escrow on devnet.' },
  expired: {
    label: 'Expired',
    color: colors.amber,
    note: 'The time ran out. The tokens stay in escrow until reclaimed or cancelled.',
  },
  released: { label: 'Released', color: colors.green, note: 'The tokens went to the buyer.' },
  cancelled: {
    label: 'Cancelled',
    color: colors.grey,
    note: 'The buyer cancelled. The tokens went back to the seller.',
  },
  reclaimed: { label: 'Reclaimed', color: colors.grey, note: 'The seller took the tokens back after expiry.' },
}

export function tradeLink(address: string) {
  return `handshake://trade/${address}`
}

export function TradeRoomScreen({ address, showInvite }: { address: string; showInvite: boolean }) {
  const { trade, outcome, terms } = useTrade(address)
  const me = useMobileWallet().account?.address.toBase58()
  const now = useNow()
  // A closed trade's account is gone, so remember what it held while this screen was open.
  const [lastSeen, setLastSeen] = useState<Trade | null>(null)
  if (trade.data && trade.data !== lastSeen) setLastSeen(trade.data)
  const details = trade.data ?? lastSeen

  const status: Status | null = trade.data
    ? now > trade.data.expiryTs
      ? 'expired'
      : 'locked'
    : (outcome.data?.outcome ?? null)

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ gap: 12, padding: 12 }}>
        <AccountSwitcher />
        {status ? (
          <Card title="Status">
            <Text style={{ color: statusLooks[status].color, fontSize: 28, fontWeight: '700' }}>
              {statusLooks[status].label}
            </Text>
            <Text>{statusLooks[status].note}</Text>
            {trade.data && status === 'locked' ? (
              <Text style={{ fontSize: 22, fontVariant: ['tabular-nums'], fontWeight: '700' }}>
                {clock(trade.data.expiryTs - now)} left
              </Text>
            ) : null}
            {outcome.data ? (
              <TextLink
                label="View the closing transaction"
                onPress={() =>
                  void Linking.openURL(`https://explorer.solana.com/tx/${outcome.data!.signature}?cluster=devnet`)
                }
              />
            ) : null}
          </Card>
        ) : trade.isError ? (
          <ErrorBox message="Couldn’t read the trade from devnet. Retrying…" />
        ) : trade.data === null ? (
          <Loading label="No trade at this address yet. Still looking…" />
        ) : (
          <Loading label="Reading the trade from devnet…" />
        )}

        {details ? <WatchdogPanel locked={status === 'locked'} terms={terms.data} trade={address} /> : null}
        <AlarmHistory trade={address} />
        {details ? <Parties trade={details} /> : null}
        {details && (me === details.seller || me === details.buyer) ? (
          <TrustCard
            address={me === details.seller ? details.buyer : details.seller}
            role={me === details.seller ? 'Buyer' : 'Seller'}
          />
        ) : null}
        {details ? <Terms trade={details} terms={terms} /> : null}
        {trade.data ? <Actions trade={trade.data} expired={status === 'expired'} /> : null}
        {trade.data && me === trade.data.seller ? <Invite trade={trade.data} initiallyOpen={showInvite} /> : null}

        <Text selectable style={{ color: colors.grey, fontSize: 12, textAlign: 'center' }}>
          Trade {address}
        </Text>
        <CoingeckoAttribution />
      </ScrollView>
    </SafeAreaView>
  )
}

const amountLabel = (t: Trade) =>
  t.mint === TEST_MINT
    ? `${tokens(fromBaseUnits(t.amount, TEST_TOKEN_DECIMALS))} ${TEST_TOKEN_SYMBOL}`
    : `${t.amount} units of ${short(t.mint)}`

function Parties({ trade }: { trade: Trade }) {
  const { account } = useMobileWallet()
  const me = account?.address.toBase58()
  const counterparty =
    me === trade.seller ? { role: 'Buyer', address: trade.buyer } : { role: 'Seller', address: trade.seller }
  const involved = me === trade.seller || me === trade.buyer
  return (
    <Card title="Deal">
      <Text style={{ fontSize: 22, fontWeight: '700' }}>{amountLabel(trade)}</Text>
      {involved ? (
        <>
          <Text style={{ fontWeight: '600' }}>You are the {me === trade.seller ? 'seller' : 'buyer'}.</Text>
          <Text>{counterparty.role}</Text>
          <Text selectable>{counterparty.address}</Text>
        </>
      ) : (
        <>
          <Text>Seller</Text>
          <Text selectable>{trade.seller}</Text>
          <Text>Buyer</Text>
          <Text selectable>{trade.buyer}</Text>
          {me ? <Text style={{ color: colors.amber }}>The selected wallet is not part of this trade.</Text> : null}
        </>
      )}
    </Card>
  )
}

/** What was agreed, and CoinGecko's view of the token it was agreed on. */
function Terms({ trade, terms }: { trade: Trade; terms: ReturnType<typeof useTrade>['terms'] }) {
  const ref = terms.data?.ref
  const verify = useQuery({
    queryKey: ['verify', ref],
    queryFn: ({ signal }) => apiGet<VerifyResult>(`/api/verify?ref=${ref}`, signal),
    enabled: !!ref,
    staleTime: 30_000,
    retry: 1,
  })
  if (!terms.data) {
    if (terms.isError) return <ErrorBox message={terms.error.message} />
    return <Loading label="Reading the agreed terms…" />
  }
  const { ngnPerToken } = terms.data
  return (
    <>
      <Card title="Agreed terms">
        {trade.mint === TEST_MINT ? (
          <Text style={{ fontSize: 22, fontWeight: '700' }}>
            {nairaTotal(fromBaseUnits(trade.amount, TEST_TOKEN_DECIMALS) * ngnPerToken)}
          </Text>
        ) : null}
        <Text>{nairaRate(ngnPerToken)} per token, the rate the seller recorded at lock.</Text>
        <Text style={{ color: colors.grey }}>Reference token (mainnet)</Text>
        <Text selectable>{terms.data.ref}</Text>
      </Card>
      <VerifyBadge query={verify} />
    </>
  )
}

function Actions({ trade, expired }: { trade: Trade; expired: boolean }) {
  const { account, connection } = useMobileWallet()
  const send = useSendInstructions()
  const refresh = useRefreshChain()
  const me = account?.address.toBase58()
  const action = useMutation({
    mutationFn: async (kind: 'cancel' | 'reclaim') => {
      const build = kind === 'cancel' ? buildCancel : buildReclaim
      await send([await build(connection, trade)])
    },
    onSettled: () => void refresh(),
  })

  if (!me) return <AccountFeatureConnect />
  return (
    <>
      {me === trade.buyer ? (
        <PrimaryButton
          busy={action.isPending}
          onPress={() => action.mutate('cancel')}
          title="Cancel trade"
          tone="red"
        />
      ) : null}
      {me === trade.seller ? (
        <>
          <PrimaryButton
            busy={action.isPending}
            disabled={!expired}
            onPress={() => action.mutate('reclaim')}
            title="Reclaim tokens"
          />
          {expired ? null : (
            <Text style={{ color: colors.grey, textAlign: 'center' }}>You can reclaim once the countdown ends.</Text>
          )}
        </>
      ) : null}
      {action.error ? <Text style={{ color: colors.red, textAlign: 'center' }}>{action.error.message}</Text> : null}
    </>
  )
}

function Invite({ trade, initiallyOpen }: { trade: Trade; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  const link = tradeLink(trade.address)
  return (
    <Card title="Invite the buyer">
      {open ? (
        <>
          <QrCode value={link} />
          <Text selectable style={{ textAlign: 'center' }}>
            {link}
          </Text>
          <Text style={{ color: colors.grey }}>
            The trade also appears on the buyer’s home screen once their wallet is connected.
          </Text>
          <PrimaryButton onPress={() => void Share.share({ message: link })} title="Share link" />
        </>
      ) : null}
      <TextLink label={open ? 'Hide invite' : 'Show invite QR'} onPress={() => setOpen(!open)} />
    </Card>
  )
}
