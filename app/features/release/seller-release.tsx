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
        throw new Error(
          verdict.checks.find((check) => check.problem)?.problem ?? 'This code failed a check. Ask for a new one.',
        )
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
  const title = amount === null ? 'Send the coins to the buyer' : `Send ${tokens(amount)} ${TEST_TOKEN_SYMBOL}`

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
      <Button icon="scan" onPress={rescan} title="Scan buyer code" variant={variant} />
      <QrScanner
        deniedHint="Allow the camera to scan the buyer’s code."
        onClose={() => setScanning(false)}
        onScanned={(text) => {
          setScanning(false)
          scan.mutate(text)
        }}
        title="Scan the buyer’s code"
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
                ? `Send the coins within ${clock(secondsLeft(verdict.payload, at))}. It can’t be undone.`
                : 'If any check fails, ask the buyer for a new code.'}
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
        title="Check buyer code"
        visible={!scanning && !scan.isIdle}
      >
        {scan.isPending ? <Loading label="Checking the code…" /> : null}
        {scan.isError ? (
          <Problem
            error={scan.error}
            message="Couldn’t check the trade. Check your connection and retry."
            onRetry={() => scan.mutate(scan.variables)}
          />
        ) : null}
        {verdict ? (
          <View accessibilityLiveRegion="polite">
            <Note icon={verdict.ok ? 'check' : 'alert'} tone={verdict.ok ? 'brand' : 'alarm'}>
              {verdict.ok ? 'The code checks out.' : 'This code failed a check. Ask for a new one.'}
            </Note>
          </View>
        ) : null}
        {verdict ? <CheckList checks={verdict.checks} /> : null}
        {alarming ? <Note tone="alarm">There’s an alarm on this trade. Check it before you send coins.</Note> : null}
        {terms?.pending ? (
          <Note icon="refresh" tone="caution">
            A new price is waiting. Use the amount below until both people confirm.
          </Note>
        ) : null}
        {verdict?.ok ? <CashAmount label="Count this cash before you send coins" terms={terms} trade={trade} /> : null}
        {release.error ? (
          <Problem
            error={release.error}
            message="Couldn’t send the coins. Check the trade before trying again."
            onRetry={scanned && verdict?.ok ? () => release.mutate({ text: scanned.text, at: nowSecs() }) : rescan}
          />
        ) : null}
      </FullScreen>
    </>
  )
}
