import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { View } from 'react-native'
import { QrScanner } from '@/components/qr-scanner'
import { Button, ButtonVariant } from '@/components/ds/button'
import { Loading, Note, Problem } from '@/components/ds/card'
import { FullScreen } from '@/components/ds/full-screen'
import { T } from '@/components/ds/text'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { Trade, buildRelease, fetchTrade } from '@/features/escrow/escrow-client'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { TradeTerms, useRefreshChain } from '@/features/escrow/use-trades'
import { tradeTokens } from '@/features/trade/use-requote'
import { clock, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'
import { CashAmount } from './cash-amount'
import { CheckList } from './check-list'
import { secondsLeft, verifyRelease } from './release-qr'
import { formatError } from '@/utils/format-error'

const nowSecs = () => Math.floor(Date.now() / 1000)

/** The seller's half: scan the buyer's code, run every check, and only then offer to release. */
export function SellerRelease({
  trade,
  terms,
  alarming,
  variant,
}: {
  trade: Trade
  terms: TradeTerms | undefined
  alarming: boolean
  variant: ButtonVariant
}) {
  const { connection } = useMobileWallet()
  const send = useSendInstructions()
  const refresh = useRefreshChain()
  const now = useNow()
  const [scanning, setScanning] = useState(false)
  const scan = useMutation({
    mutationFn: async (text: string) => ({ text, onChain: await fetchTrade(connection, trade.address) }),
  })
  const release = useMutation({
    mutationFn: async ({ text }: { text: string; at: number }) => {
      // Checked again against the chain and the clock as they are now, not as they were at the scan.
      const onChain = await fetchTrade(connection, trade.address)
      const verdict = verifyRelease(text, { trade: trade.address, onChain, now: nowSecs() })
      if (!onChain || !verdict.ok)
        throw new Error(verdict.checks.find((check) => check.problem)?.problem ?? 'The code no longer checks out.')
      await send([await buildRelease(connection, onChain)])
    },
    onSettled: () => refresh(),
  })
  // Once Release is pressed, the countdown stops mattering: the verdict stays as it was at that moment.
  const at = release.isPending || release.isSuccess ? (release.variables?.at ?? now) : now
  const scanned = scan.data
  const verdict = scanned
    ? verifyRelease(scanned.text, { trade: trade.address, onChain: scanned.onChain, now: at })
    : null
  const amount = tradeTokens(trade)
  const title = amount === null ? 'Release the tokens' : `Release ${tokens(amount)} ${TEST_TOKEN_SYMBOL}`

  function close() {
    scan.reset()
    release.reset()
  }
  function rescan() {
    close()
    setScanning(true)
  }

  return (
    <>
      <Button icon="scan" onPress={rescan} title="Scan to release" variant={variant} />
      <QrScanner
        deniedHint="Allow the camera to scan the buyer’s release code."
        onClose={() => setScanning(false)}
        onScanned={(text) => {
          setScanning(false)
          scan.mutate(text)
        }}
        title="Scan the buyer’s release code"
        visible={scanning}
      />
      <FullScreen
        actions={
          <>
            <Button
              disabled={!verdict?.ok}
              icon="lock"
              loading={release.isPending}
              // No `scan.data!` here: the React Compiler reads what a handler reads while rendering.
              onPress={() => scanned && release.mutate({ text: scanned.text, at: nowSecs() })}
              title={title}
            />
            <T center color="ink-muted" v="body-sm">
              {verdict?.ok && verdict.payload
                ? `Release within ${clock(secondsLeft(verdict.payload, at))}. It can’t be undone.`
                : 'Release unlocks only when every check passes.'}
            </T>
            <Button
              disabled={release.isPending}
              icon="scan"
              onPress={rescan}
              size="md"
              title="Scan again"
              variant="secondary"
            />
            <Button disabled={release.isPending} onPress={close} size="md" title="Close" variant="ghost" />
          </>
        }
        onClose={() => {
          if (!release.isPending) close()
        }}
        title="Release check"
        visible={!scanning && !scan.isIdle}
      >
        {scan.isPending ? <Loading label="Checking the code against devnet…" /> : null}
        {scan.isError ? (
          <Problem
            message={`Couldn’t read the trade from devnet. ${formatError(scan.error)}`}
            onRetry={() => scan.mutate(scan.variables)}
          />
        ) : null}
        {verdict ? (
          <View accessibilityLiveRegion="polite">
            <Note icon={verdict.ok ? 'check' : 'alert'} tone={verdict.ok ? 'brand' : 'alarm'}>
              {verdict.ok ? 'The code checks out.' : 'Don’t release. This code failed a check.'}
            </Note>
          </View>
        ) : null}
        {verdict ? <CheckList checks={verdict.checks} /> : null}
        {alarming ? (
          <Note tone="alarm">The watchdog raised an alarm on this trade. Check it before you release.</Note>
        ) : null}
        {terms?.pending ? (
          <Note icon="refresh" tone="caution">
            A new price is waiting to be accepted. The amount below is still the agreed one.
          </Note>
        ) : null}
        {verdict?.ok ? <CashAmount label="Count this cash before you release" terms={terms} trade={trade} /> : null}
        {release.error ? <Note tone="alarm">{formatError(release.error)}</Note> : null}
      </FullScreen>
    </>
  )
}
