import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Modal, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AlarmSheet } from '@/components/ds/alarm-sheet'
import { Attribution } from '@/components/ds/attribution'
import { Button } from '@/components/ds/button'
import { Loading, Note } from '@/components/ds/card'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { TEST_TOKEN_SYMBOL } from '@/features/escrow/config'
import { buildCancel } from '@/features/escrow/escrow-client'
import { nextStep } from '@/features/escrow/requote'
import { useSendInstructions } from '@/features/escrow/use-send-instructions'
import { useRefreshChain, useTrade } from '@/features/escrow/use-trades'
import { tradeTokens, useCurrentQuote, useParty, useRequote } from '@/features/trade/use-requote'
import { AccountSwitcher } from '@/features/wallet/account-switcher'
import { space } from '@/theme'
import { clock, nairaRate, nairaTotal, timeOfDay, tokens } from '@/utils/format'
import { useNow } from '@/utils/use-now'
import { ActiveAlarm, alarmStore, useActiveAlarm } from './alarm-store'
import { alarmTitle, dismissAlarmNotification } from './notifications'
import { useRinger } from './use-ringer'
import { formatError } from '@/utils/format-error'

function percentChange(from: number, to: number): string {
  const percent = ((to / from - 1) * 100).toFixed(1)
  // A move too small to show has no direction.
  if (Number(percent) === 0) return '0.0%'
  return Number(percent) > 0 ? `+${percent}%` : `−${percent.slice(1)}%`
}

/** Sits above every screen and appears whenever the watchdog raises an alarm. */
export function AlarmModal() {
  const alarm = useActiveAlarm()
  useRinger(!!alarm?.ringing)
  if (!alarm) return null
  return (
    <Modal animationType="fade" navigationBarTranslucent onRequestClose={close} statusBarTranslucent visible>
      <SafeAreaProvider>
        {alarm.replaySymbol ? (
          <AlarmSheet
            actions={
              <>
                {alarm.ringing ? <Button onPress={alarmStore.silence} title="Silence" variant="secondary" /> : null}
                <Button onPress={close} title="Back to replay" />
              </>
            }
            footer="This alarm is part of the replay."
            kicker={`Replay alarm · ${alarm.replaySymbol}`}
            messages={alarm.events.map((e) => e.message)}
            ringing={alarm.ringing}
            title={alarmTitle(alarm.events.map((e) => e.type))}
          >
            <Attribution />
          </AlarmSheet>
        ) : (
          <Alarm alarm={alarm} key={alarm.trade} />
        )}
      </SafeAreaProvider>
    </Modal>
  )
}

function close() {
  const alarm = alarmStore.get()
  if (alarm) void dismissAlarmNotification(alarm.trade)
  alarmStore.close()
}

function Alarm({ alarm }: { alarm: ActiveAlarm }) {
  const { account, connection } = useMobileWallet()
  const { trade, details, terms } = useTrade(alarm.trade)
  const party = useParty(details)
  const amount = tradeTokens(details)
  const quote = useCurrentQuote(terms.data?.ref, amount)
  const requote = useRequote(details)
  const send = useSendInstructions()
  const refresh = useRefreshChain()
  const now = useNow()
  // For the seller, walking away is a wait, so it is explained before the sheet closes.
  const walk = useMutation({
    mutationFn: async (who: 'seller' | 'buyer') => {
      if (who === 'buyer') await send([await buildCancel(connection, details!)])
    },
    onSuccess: (_, who) => {
      if (who === 'buyer') close()
    },
    onSettled: () => refresh(),
  })
  const explaining = walk.variables === 'seller' && walk.isSuccess && party === 'seller'

  const agreed = terms.data?.ngnPerToken
  const market = quote.data?.ngnPerToken
  const facts =
    agreed && market
      ? [
          { label: 'Agreed', value: nairaRate(agreed) },
          { label: 'Now', value: nairaRate(market) },
          { label: 'Change', value: percentChange(agreed, market) },
        ]
      : undefined
  const open = trade.data !== null
  const step = party && market && terms.data ? nextStep(party, terms.data.pending, market) : null
  const total = (rate: string) => (amount === null ? nairaRate(Number(rate)) : nairaTotal(amount * Number(rate)))
  const other = party === 'seller' ? 'buyer' : 'seller'
  const busy = requote.isPending || walk.isPending
  const latest = alarm.events.reduce((a, e) => (e.raisedAt > a ? e.raisedAt : a), '')

  return (
    <AlarmSheet
      actions={
        <>
          {!open ? null : !account ? (
            <AccountFeatureConnect />
          ) : explaining ? null : party ? (
            <>
              {step && step.kind !== 'waiting' ? (
                <Button
                  disabled={busy}
                  icon="refresh"
                  loading={requote.isPending}
                  onPress={() => {
                    alarmStore.silence()
                    requote.mutate(step.rate, { onSuccess: close })
                  }}
                  title={
                    step.kind === 'accept'
                      ? `Accept re-quote at ${total(step.rate)}`
                      : `Re-quote at ${total(step.rate)}`
                  }
                />
              ) : null}
              <Button
                disabled={busy}
                loading={walk.isPending}
                onPress={() => {
                  alarmStore.silence()
                  walk.mutate(party)
                }}
                title={party === 'buyer' ? 'Cancel trade and walk away' : 'Walk away'}
                variant="secondary"
              />
            </>
          ) : null}
          {explaining || !open ? (
            <Button onPress={close} title="Close alarm" />
          ) : (
            <Button
              onPress={alarm.ringing ? alarmStore.silence : close}
              size="md"
              title={alarm.ringing ? 'Silence' : 'Close and keep watching'}
              variant="ghost"
            />
          )}
        </>
      }
      facts={facts}
      kicker={`${alarm.demo ? 'Replay test' : 'Watchdog alarm'} · ${latest ? timeOfDay(latest).slice(0, 5) : 'now'}`}
      messages={alarm.events.map((e) => e.message)}
      ringing={alarm.ringing}
      title={alarmTitle(alarm.events.map((e) => e.type))}
    >
      <Attribution />
      {!open ? (
        <Note icon="check" tone="neutral">
          This trade is already closed.
        </Note>
      ) : !details || !terms.data ? (
        <Loading label="Reading the trade from devnet…" />
      ) : !market ? (
        quote.isError ? (
          <Note tone="caution">Couldn’t get the current rate: {quote.error.message}</Note>
        ) : (
          <Loading label="Getting the current rate…" />
        )
      ) : null}
      {open && account && details && !party ? (
        <View style={{ gap: space[2] }}>
          <Note tone="caution">The selected wallet is not part of this trade.</Note>
          <AccountSwitcher />
        </View>
      ) : null}
      {open && party && step?.kind === 'waiting' ? (
        <Note icon="clock" tone="neutral">
          You offered {total(step.rate)}. Waiting for the {other} to accept it.
        </Note>
      ) : null}
      {open && party && !explaining && step?.kind === 'accept' ? (
        <Note icon="refresh" tone="neutral">
          The {other} offered {nairaRate(Number(step.rate))} per token. Accepting makes it the new agreed rate.
        </Note>
      ) : null}
      {open && party && !explaining && step?.kind === 'offer' && amount !== null ? (
        <Note icon="refresh" tone="neutral">
          Re-quoting offers {nairaRate(Number(step.rate))} per token to the {other}. It counts once they sign it too.
        </Note>
      ) : null}
      {explaining && details ? (
        <Note icon="clock" tone="caution">
          Don’t hand over or release anything. Only the buyer can cancel before the countdown ends. Ask them to, or wait{' '}
          {clock(Math.max(0, details.expiryTs - now))} and reclaim your{' '}
          {amount === null ? 'tokens' : `${tokens(amount)} ${TEST_TOKEN_SYMBOL}`} in the trade room.
        </Note>
      ) : null}
      {requote.error ? <Note tone="alarm">{formatError(requote.error)}</Note> : null}
      {walk.error ? <Note tone="alarm">{formatError(walk.error)}</Note> : null}
    </AlarmSheet>
  )
}
