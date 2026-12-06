import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Attribution } from '@/components/ds/attribution'
import { Badge } from '@/components/ds/badge'
import { Button } from '@/components/ds/button'
import { Card, Loading, Problem } from '@/components/ds/card'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { Tone, toneColors } from '@/components/ds/tone'
import { alarmStore } from '@/features/alarm/alarm-store'
import { postAlarmNotification } from '@/features/alarm/notifications'
import type { TradeTerms } from '@/features/escrow/use-trades'
import { radius, space, useTheme } from '@/theme'
import { AlarmType, WatchResult } from '@/utils/api'
import { grouped, nairaRate, timeOfDay } from '@/utils/format'
import { alarmMessage } from '@/utils/market-copy'
import { useNow } from '@/utils/use-now'
import { useAlarmHistory, useWatchdog } from './use-watchdog'

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`
const authority = (v: boolean | null) => (v === null ? 'unknown' : v ? 'on' : 'revoked')

const ago = (seconds: number) =>
  seconds < 5 ? 'just now' : seconds < 90 ? `${seconds}s ago` : `${Math.round(seconds / 60)} min ago`

export function WatchdogPanel({
  trade,
  terms,
  locked,
}: {
  trade: string
  terms: TradeTerms | undefined
  locked: boolean
}) {
  const watchdog = useWatchdog(trade, terms, locked)
  const { baseline, check, watching } = watchdog
  const history = useAlarmHistory(trade)
  const now = useNow()
  const [testing, setTesting] = useState(false)
  const result = check.data

  // Only a locked trade is watched. Afterwards the alarm history is the record.
  if (!locked) return null
  if (!result) {
    const failed = baseline.error ?? check.error
    if (!failed) return <Loading label="Checking the coin…" />
    return (
      <Problem
        error={failed}
        message="Couldn’t check this coin. Retry before you trade."
        onRetry={() => void (baseline.error ? baseline.refetch() : check.refetch())}
      />
    )
  }

  const record = baseline.data
  const alarms = result.alarms.length
  const open = (history.data ?? []).filter((e) => !e.clearedAt)
  const badge: { tone: Tone; label: string } = alarms
    ? { tone: 'alarm', label: alarms === 1 ? '1 alarm' : `${alarms} alarms` }
    : result.missing.length
      ? { tone: 'caution', label: 'Some checks missing' }
      : { tone: 'brand', label: 'All clear' }

  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
        {/* Developer switch: hold the title to force test alarms. */}
        <Pressable delayLongPress={900} onLongPress={() => setTesting(!testing)} style={{ flex: 1 }}>
          <T accessibilityRole="header" v="headline">
            Trade watch
          </T>
          <T color="ink-muted" v="caption">
            {watching ? `Live · checked ${ago(Math.max(0, now - Math.floor(check.dataUpdatedAt / 1000)))}` : 'Paused'}
          </T>
        </Pressable>
        <Badge dot label={badge.label} pulse={watching && !alarms} tone={badge.tone} />
      </View>
      <WatchdogSignals result={result} />
      {check.error ? (
        <Problem
          error={check.error}
          message="The latest check failed. Retry for an update."
          onRetry={() => void check.refetch()}
        />
      ) : null}
      <T color="ink-muted" v="caption">
        Checks every 30 seconds while this screen is open.{' '}
        {record
          ? record.origin === 'first-view'
            ? `This phone started comparing prices at ${timeOfDay(record.savedAt)}.`
            : `Compared with when you locked the coins (${timeOfDay(record.savedAt)}).`
          : ''}
      </T>
      {open.length ? (
        <Button
          icon="bell"
          onPress={() => alarmStore.open(trade, open)}
          size="md"
          title="Respond to alarm"
          variant="secondary"
        />
      ) : null}
      {watching ? (
        <Button
          icon="refresh"
          loading={check.isFetching}
          onPress={() => void check.refetch()}
          size="md"
          title="Check now"
          variant="ghost"
        />
      ) : null}
      {testing ? <TestSwitch onClose={() => setTesting(false)} trade={trade} watchdog={watchdog} /> : null}
      <Attribution />
    </Card>
  )
}

const TESTS: { type: AlarmType; label: string }[] = [
  { type: 'PRICE_MOVE', label: 'price change' },
  { type: 'LIQUIDITY_PULLED', label: 'harder to sell' },
  { type: 'WHALE_SELLING', label: 'big holder selling' },
  { type: 'AUTHORITY_CHANGED', label: 'coin rules change' },
]

function TestSwitch({
  trade,
  watchdog,
  onClose,
}: {
  trade: string
  watchdog: ReturnType<typeof useWatchdog>
  onClose: () => void
}) {
  const { c } = useTheme()
  return (
    <View
      style={{
        borderColor: c['line-strong'],
        borderRadius: radius.md,
        borderStyle: 'dashed',
        borderWidth: 1,
        gap: space[2],
        padding: space[3],
      }}
    >
      <T v="label">Test alarms</T>
      {TESTS.map((t) => (
        <Button
          key={t.type}
          onPress={() => void watchdog.forceAlarm(t.type)}
          size="md"
          title={`Force ${t.label}`}
          variant="secondary"
        />
      ))}
      <Button
        onPress={() =>
          void postAlarmNotification({
            trade,
            title: 'Test alarm',
            body: 'Test alarm. Open Handshake to see what happened.',
            afterSeconds: 10,
          })
        }
        size="md"
        title="Send alert in 10 seconds"
        variant="secondary"
      />
      <Button onPress={() => void watchdog.clearForced()} size="md" title="Clear test alarms" variant="ghost" />
      <Button onPress={onClose} size="md" title="Hide test alarms" variant="ghost" />
    </View>
  )
}

export function WatchdogSignals({ result }: { result: WatchResult }) {
  const s = result.snapshot
  const alarmed = (type: AlarmType) => result.alarms.some((a) => a.type === type)
  // An official stablecoin is only watched on its naira price, unless something else was raised.
  const shown = (type: AlarmType) => (!s.isStable || alarmed(type)) && (type !== 'WHALE_SELLING' || !s.holdersIgnored)
  return (
    <View>
      <Signal
        alarm={alarmed('PRICE_MOVE')}
        detail={`${nairaRate(s.ngnPerToken)} now, ${nairaRate(s.agreedNgnPerToken)} agreed`}
        first
        icon="trend"
        label="Price change"
        value={signed(s.priceChangePct)}
      />
      {shown('LIQUIDITY_PULLED') ? (
        <Signal
          alarm={alarmed('LIQUIDITY_PULLED')}
          detail={
            s.liquidity ? `$${grouped(s.liquidity.currentUsd)} now, $${grouped(s.liquidity.baselineUsd)} before` : null
          }
          icon="droplet"
          label="How easy it is to sell"
          value={s.liquidity ? signed(s.liquidity.changePct) : null}
        />
      ) : null}
      {shown('WHALE_SELLING') ? (
        <Signal
          alarm={alarmed('WHALE_SELLING')}
          detail={
            s.holders
              ? `Watching ${s.holders.watched} big holders${s.holders.unseen ? ` · ${s.holders.unseen} missing` : ''}`
              : null
          }
          icon="users"
          label="Big holders"
          value={s.holders ? (s.holders.worstDropPct > 0 ? `−${s.holders.worstDropPct}%` : 'No drop seen') : null}
        />
      ) : null}
      {shown('AUTHORITY_CHANGED') ? (
        <Signal
          alarm={alarmed('AUTHORITY_CHANGED')}
          detail={
            s.authorities ? `Print ${authority(s.authorities.mint)}, freeze ${authority(s.authorities.freeze)}` : null
          }
          icon="key"
          label="What the creator can do"
          value={s.authorities ? (s.authorities.changed.length ? 'Changed' : 'Unchanged') : null}
        />
      ) : null}
      {s.isStable ? (
        <T color="ink-muted" style={{ paddingTop: space[2] }} v="body-sm">
          We only watch the naira price for this coin.
        </T>
      ) : s.holdersIgnored ? (
        <T color="ink-muted" style={{ paddingTop: space[2] }} v="body-sm">
          We don’t watch big holders for SOL. Its biggest holders are exchanges and trading pools, which move money all day.
        </T>
      ) : null}
    </View>
  )
}

function Signal({
  icon,
  label,
  value,
  detail,
  alarm,
  first,
}: {
  icon: IconName
  label: string
  value: string | null
  detail: string | null
  alarm: boolean
  first?: boolean
}) {
  const { c } = useTheme()
  const tone: Tone = alarm ? 'alarm' : value === null ? 'caution' : 'brand'
  const look = toneColors(tone)
  return (
    <View
      style={{
        alignItems: 'center',
        borderTopColor: c.line,
        borderTopWidth: first ? 0 : 1,
        flexDirection: 'row',
        gap: space[3],
        paddingTop: first ? 0 : space[3],
        paddingBottom: space[3],
      }}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c[look.soft],
          borderRadius: radius.md,
          height: 36,
          justifyContent: 'center',
          width: 36,
        }}
      >
        <Icon color={look.ink} name={alarm ? 'alert' : icon} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {detail ? (
          <T color="ink-muted" v="caption">
            {detail}
          </T>
        ) : null}
      </View>
      <T color={look.ink} style={{ flexShrink: 0 }} v="headline">
        {value ?? (alarm ? 'Alarm' : 'Check again')}
      </T>
    </View>
  )
}

/** Every alarm this phone has seen for the trade, newest first. */
export function AlarmHistory({ trade }: { trade: string }) {
  const history = useAlarmHistory(trade)
  if (!history.data?.length) return null
  return (
    <Card>
      <T accessibilityRole="header" v="headline">
        Alarm history
      </T>
      {[...history.data].reverse().map((e) => (
        <View key={`${e.type}-${e.raisedAt}`}>
          <T color={e.clearedAt ? 'ink-muted' : 'alarm-ink'} v="body-sm">
            {alarmMessage(e.type, e.message)}
          </T>
          <T color="ink-muted" v="caption">
            Raised {timeOfDay(e.raisedAt)} ·{' '}
            {e.clearedAt ? `cleared ${timeOfDay(e.clearedAt)}` : `last seen ${timeOfDay(e.lastSeenAt)}`}
          </T>
        </View>
      ))}
      <Attribution />
    </Card>
  )
}
