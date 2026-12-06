import { PublicKey } from '@solana/web3.js'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useIsFocused } from 'expo-router'
import { useState } from 'react'
import { Linking, Share, View } from 'react-native'
import { QrCode } from '@/components/qr-code'
import { AddressChip } from '@/components/ds/address-chip'
import { AmountDisplay } from '@/components/ds/amount-display'
import { Attribution } from '@/components/ds/attribution'
import { Badge } from '@/components/ds/badge'
import { Button } from '@/components/ds/button'
import { Card, Loading, Note, Problem } from '@/components/ds/card'
import { Screen } from '@/components/ds/screen'
import { T } from '@/components/ds/text'
import { Tone } from '@/components/ds/tone'
import { TradeProgress } from '@/components/ds/trade-progress'
import { VerifyBadge } from '@/components/verify-badge'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { BackgroundWatch } from '@/features/alarm/background-watch'
import { Outcome, Trade, buildCancel, buildReclaim, buildUnwrapSol } from '@/features/escrow/escrow-client'
import { WSOL_MINT } from '@/features/escrow/escrow-token'
import { nextStep } from '@/features/escrow/requote'
import { useFollowTrade } from '@/features/widget/use-follow-trade'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { TradeTerms, useRefreshChain, useTrade } from '@/features/escrow/use-trades'
import { BuyerRelease } from '@/features/release/buyer-release'
import { PracticeRelease } from '@/features/release/practice-release'
import { SellerRelease } from '@/features/release/seller-release'
import { ReplayPlayer } from '@/features/replay/replay-player'
import { TrustCard } from '@/features/trade/trust-card'
import { tradeSymbol, tradeTokens, useCurrentQuote, useParty, useRequote } from '@/features/trade/use-requote'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { useAlarmHistory } from '@/features/watchdog/use-watchdog'
import { AlarmHistory, WatchdogPanel } from '@/features/watchdog/watchdog-panel'
import { space } from '@/theme'
import { API_URL, VerifyResult, apiGet } from '@/utils/api'
import { clock, nairaRate, nairaTotal, short, timeOfDay, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'

type Status = 'locked' | 'expired' | Outcome

const statusLooks: Record<Status, { label: string; tone: Tone; note: string }> = {
  locked: { label: 'Locked', tone: 'brand', note: 'The coins stay locked safely until you meet.' },
  expired: {
    label: 'Time’s up',
    tone: 'caution',
    note: 'Time’s up. The seller can take the coins back.',
  },
  released: { label: 'Coins sent', tone: 'neutral', note: 'The buyer got the coins.' },
  cancelled: { label: 'Cancelled', tone: 'neutral', note: 'The buyer cancelled. The seller got the coins back.' },
  reclaimed: { label: 'Coins returned', tone: 'neutral', note: 'The seller took the coins back when time ran out.' },
}

/**
 * The link the seller shares. It opens a preview page in any browser or chat app, shows as a Blink where those
 * are supported, and has an "Open in Handshake" button. Without a backend address it falls back to the app link.
 */
export function tradeLink(address: string) {
  return API_URL ? `${API_URL}/api/actions/trade/${address}` : `handshake://trade/${address}`
}

export function TradeRoomScreen({
  address,
  showInvite,
  practiceSeller,
}: {
  address: string
  showInvite: boolean
  practiceSeller?: string
}) {
  const { trade, details, outcome, terms } = useTrade(address)
  const party = useParty(details)
  const history = useAlarmHistory(address)
  const now = useNow()
  const focused = useIsFocused()

  const status: Status | null = trade.data
    ? now > trade.data.expiryTs
      ? 'expired'
      : 'locked'
    : (outcome.data?.outcome ?? null)

  const amount = tradeTokens(details)
  const practice = !!practiceSeller
  useFollowTrade(address, status === 'locked' && !practice, trade.data === null && !!outcome.data)
  const quote = useCurrentQuote(trade.data && focused && !practice ? terms.data?.ref : undefined, amount)
  const alarming = status === 'locked' && !!history.data?.some((e) => !e.clearedAt)
  const badge: { tone: Tone; label: string; live?: boolean } | null = !status
    ? null
    : alarming
      ? { tone: 'alarm', label: 'Alarm' }
      : status === 'locked' && focused && !practice
        ? { tone: 'brand', label: 'Watching', live: true }
        : statusLooks[status]

  return (
    <Screen
      actions={
        trade.data ? (
          <Actions
            alarming={!!history.data?.some((e) => !e.clearedAt)}
            expired={status === 'expired'}
            practice={practiceSeller === trade.data.seller}
            quote={quote}
            terms={terms.data}
            trade={trade.data}
          />
        ) : null
      }
      right={badge ? <Badge dot label={badge.label} pulse={badge.live} tone={badge.tone} /> : null}
      title={practice ? 'Practice trade' : 'Trade room'}
    >
      <AccountSwitcher />
      {status === 'locked' ? <TradeProgress step={2} /> : status === 'released' ? <TradeProgress step={4} /> : null}
      {status && status !== 'locked' ? (
        <Card>
          <T accessibilityRole="header" v="title">
            {statusLooks[status].label}
          </T>
          <T>{statusLooks[status].note}</T>
          {outcome.data ? (
            <Button
              onPress={() =>
                void Linking.openURL(`https://explorer.solana.com/tx/${outcome.data!.signature}?cluster=devnet`)
              }
              size="md"
              title="Open the closing record"
              variant="secondary"
            />
          ) : null}
        </Card>
      ) : null}
      {!status ? (
        trade.isError ? (
          <Problem
            error={trade.error}
            message="Couldn’t load the trade. Check your connection and retry."
            onRetry={() => void trade.refetch()}
          />
        ) : trade.data === null && outcome.isError ? (
          <Problem
            error={outcome.error}
            message="Couldn’t load the trade history. Retry in a moment."
            onRetry={() => void outcome.refetch()}
          />
        ) : trade.data === null ? (
          <Loading label="Still looking for this trade. If it doesn’t show up, check the code in the invite." />
        ) : (
          <Loading label="Finding your trade…" />
        )
      ) : null}

      {details ? (
        <Amount expiresIn={status === 'locked' ? details.expiryTs - now : null} terms={terms} trade={details} />
      ) : null}
      {practice && status === 'locked' ? (
        <>
          <Note icon="help" tone="neutral">
            This trade uses practice money. Tap Play replay to see an alarm. Then tap Confirm and get coins.
          </Note>
          <ReplayPlayer />
        </>
      ) : null}
      {practice && status === 'released' ? (
        <Note icon="check" tone="brand">
          Practice complete. Check your balance on Home.
        </Note>
      ) : null}
      {trade.data && terms.data?.pending ? <Offer terms={terms.data} trade={trade.data} /> : null}
      {details && !practice ? <WatchdogPanel locked={status === 'locked'} terms={terms.data} trade={address} /> : null}
      <BackgroundWatch
        closed={trade.data === null && !!outcome.data}
        role={party}
        terms={terms.data}
        trade={address}
        watching={focused && status === 'locked'}
      />
      <AlarmHistory trade={address} />
      {details && party ? (
        <TrustCard
          address={party === 'seller' ? details.buyer : details.seller}
          role={party === 'seller' ? 'Buyer' : 'Seller'}
        />
      ) : null}
      {terms.data ? <ReferenceToken mint={terms.data.ref} /> : null}
      {trade.data && party === 'seller' ? <Invite initiallyOpen={showInvite} trade={trade.data} /> : null}
      {details ? <Parties address={address} trade={details} /> : null}
    </Screen>
  )
}

/** The deal, naira first. */
function Amount({
  trade,
  terms,
  expiresIn,
}: {
  trade: Trade
  terms: ReturnType<typeof useTrade>['terms']
  expiresIn: number | null
}) {
  const party = useParty(trade)
  const amount = tradeTokens(trade)
  const what =
    amount === null ? `${trade.amount} units of ${short(trade.mint)}` : `${tokens(amount)} ${tradeSymbol(trade)}`
  const doing = party === 'seller' ? `Selling ${what} for` : party === 'buyer' ? `Buying ${what} for` : `${what} locked`
  if (!terms.data) {
    if (terms.isError)
      return (
        <Problem
          error={terms.error}
          message="Couldn’t load the agreed price. Retry in a moment."
          onRetry={() => void terms.refetch()}
        />
      )
    return <Loading label="Reading the agreed terms…" />
  }
  const { ngnPerToken, agreedAt } = terms.data
  const source = agreedAt
    ? `confirmed by both at ${timeOfDay(new Date(agreedAt * 1000).toISOString())}`
    : 'the price when the seller locked the coins'
  return (
    <Card>
      {amount === null ? (
        <T center v="headline">
          {doing}
        </T>
      ) : (
        <AmountDisplay
          center
          detail={`${nairaRate(ngnPerToken)} per coin, ${source}`}
          label={doing}
          naira={amount * ngnPerToken}
        />
      )}
      {expiresIn === null ? null : (
        <T center v="headline">
          {clock(Math.max(0, expiresIn))} left
        </T>
      )}
      <View style={{ alignItems: 'center' }}>
        <Attribution center />
      </View>
    </Card>
  )
}

/** A new rate one side has signed and the other hasn't yet. */
function Offer({ trade, terms }: { trade: Trade; terms: TradeTerms }) {
  const party = useParty(trade)
  const amount = tradeTokens(trade)
  const offer = terms.pending!
  const mine = party === offer.by
  const total = amount === null ? `${nairaRate(offer.ngnPerToken)} per coin` : nairaTotal(amount * offer.ngnPerToken)
  return (
    <Note icon="refresh" tone={mine ? 'neutral' : 'caution'}>
      {mine
        ? `You offered a new price: ${total}. Nothing changes until the ${offer.by === 'seller' ? 'buyer' : 'seller'} accepts it.`
        : `The ${offer.by} offered a new price: ${total} (${nairaRate(offer.ngnPerToken)} per coin). Accept it to use the new price.`}
    </Note>
  )
}

/** CoinGecko's view of the token the rate was agreed on. */
function ReferenceToken({ mint }: { mint: string }) {
  const verify = useQuery({
    queryKey: ['verify', mint],
    queryFn: ({ signal }) => apiGet<VerifyResult>(`/api/verify?ref=${mint}`, signal),
    staleTime: 30_000,
    retry: 1,
  })
  return (
    <View style={{ gap: space[2] }}>
      <AddressChip address={mint} label="Coin we watch" />
      <VerifyBadge query={verify} />
    </View>
  )
}

function Actions({
  trade,
  terms,
  quote,
  expired,
  alarming,
  practice,
}: {
  trade: Trade
  terms: TradeTerms | undefined
  quote: ReturnType<typeof useCurrentQuote>
  expired: boolean
  alarming: boolean
  practice: boolean
}) {
  const { account, connection } = useMobileWallet()
  const party = useParty(trade)
  const send = useSendInstructions()
  const refresh = useRefreshChain()
  const requote = useRequote(trade)
  const now = useNow()
  const amount = tradeTokens(trade)
  const action = useMutation({
    mutationFn: async (kind: 'cancel' | 'reclaim') => {
      const build = kind === 'cancel' ? buildCancel : buildReclaim
      // A seller taking SOL back gets wrapped SOL; unwrap it in the same step.
      const unwrap = kind === 'reclaim' && trade.mint === WSOL_MINT ? [buildUnwrapSol(new PublicKey(trade.seller))] : []
      await send([await build(connection, trade), ...unwrap])
    },
    onSettled: () => refresh(),
  })

  if (!account) return <AccountFeatureConnect />
  if (!party)
    return (
      <T center color="ink-muted" v="body-sm">
        This wallet isn’t part of the trade. Switch to the buyer’s or seller’s wallet.
      </T>
    )

  const market = quote.data?.ngnPerToken
  const step = !expired && terms && market ? nextStep(party, terms.pending, market) : null
  const total = (rate: string) => (amount === null ? nairaRate(Number(rate)) : nairaTotal(amount * Number(rate)))
  const busy = action.isPending || requote.isPending
  // The seller can offer a new price at any time; the buyer's turn is to accept one.
  const offering = step?.kind === 'offer' && party === 'seller'
  const error = requote.error ?? action.error
  const handshake = { alarming, terms, trade }

  return (
    <>
      {error ? (
        <Problem
          error={error}
          onRetry={() => {
            if (requote.error && step && step.kind !== 'waiting') requote.mutate(step.rate)
            else if (action.error && action.variables) action.mutate(action.variables)
            else void refresh()
          }}
        />
      ) : null}
      {step?.kind === 'accept' ? (
        <Button
          disabled={busy}
          icon="refresh"
          loading={requote.isPending}
          onPress={() => requote.mutate(step.rate)}
          title={`Accept new price ${total(step.rate)}`}
        />
      ) : null}
      {/* Release stays possible after expiry: the program allows it until the seller reclaims. */}
      {party === 'buyer' ? (
        practice ? (
          <PracticeRelease trade={trade} />
        ) : (
          <BuyerRelease {...handshake} variant={step?.kind === 'accept' || expired ? 'secondary' : 'primary'} />
        )
      ) : (
        <>
          {expired ? (
            <Button
              disabled={busy}
              loading={action.isPending}
              onPress={() => action.mutate('reclaim')}
              title={amount === null ? 'Take your coins back' : `Take back ${tokens(amount)} ${tradeSymbol(trade)}`}
            />
          ) : null}
          <SellerRelease {...handshake} variant={step?.kind === 'accept' || expired ? 'secondary' : 'primary'} />
        </>
      )}
      {offering ? (
        <Button
          disabled={busy}
          icon="refresh"
          loading={requote.isPending}
          onPress={() => requote.mutate(step.rate)}
          title={`Offer ${total(step.rate)}`}
          variant="secondary"
        />
      ) : null}
      {party === 'buyer' ? (
        <Button
          disabled={busy}
          loading={action.isPending}
          onPress={() => action.mutate('cancel')}
          title="Cancel trade"
          variant="secondary"
        />
      ) : expired ? null : (
        <Button
          disabled
          onPress={() => {}}
          size="md"
          title={`Take coins back in ${clock(Math.max(0, trade.expiryTs - now))}`}
          variant="ghost"
        />
      )}
    </>
  )
}

function Invite({ trade, initiallyOpen }: { trade: Trade; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  const link = tradeLink(trade.address)
  return (
    <Card>
      <T accessibilityRole="header" v="headline">
        Invite the buyer
      </T>
      {open ? (
        <>
          <QrCode value={link} />
          <AddressChip address={trade.address} label="Trade code" />
          <T color="ink-muted" v="body-sm">
            Send the link, or let the buyer scan this code. They see the amount and status before installing anything.
          </T>
          <Button
            onPress={() => void Share.share({ message: `I locked coins for you in Handshake. Check the trade before we meet: ${link}` })}
            size="md"
            title="Share invite link"
            variant="secondary"
          />
        </>
      ) : null}
      <Button
        onPress={() => setOpen(!open)}
        size="md"
        title={open ? 'Hide invite' : 'Show invite code'}
        variant="ghost"
      />
    </Card>
  )
}

function Parties({ trade, address }: { trade: Trade; address: string }) {
  const party = useParty(trade)
  return (
    <Card>
      <AddressChip address={trade.seller} label={party === 'seller' ? 'Seller (you)' : 'Seller'} />
      <AddressChip address={trade.buyer} label={party === 'buyer' ? 'Buyer (you)' : 'Buyer'} />
      <AddressChip address={address} label="Trade code" />
    </Card>
  )
}
