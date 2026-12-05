import { Text, View } from 'react-native'
import { CoingeckoAttribution } from '@/components/coingecko-attribution'
import { Card, ErrorBox, Loading, TextLink, colors } from '@/components/ui'
import type { TradeMemo } from '@/features/escrow/memo'
import { AlarmType, WatchResult } from '@/utils/api'
import { grouped, nairaRate, timeOfDay } from '@/utils/format'
import { useAlarmHistory, useWatchdog } from './use-watchdog'

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}%`
const authority = (v: boolean | null) => (v === null ? 'unknown' : v ? 'on' : 'revoked')

export function WatchdogPanel({
  trade,
  terms,
  locked,
}: {
  trade: string
  terms: TradeMemo | undefined
  locked: boolean
}) {
  const { baseline, check, watching } = useWatchdog(trade, terms, locked)
  const result = check.data

  // Only a locked trade is watched. Afterwards the alarm history is the record.
  if (!locked) return null
  if (!result) {
    const failed = baseline.error ?? check.error
    if (!failed) return <Loading label="The watchdog is taking its first look…" />
    return (
      <View style={{ gap: 4 }}>
        <ErrorBox message={`The watchdog can’t check this token yet. ${failed.message}`} />
        <TextLink label="Try again" onPress={() => void (baseline.error ? baseline.refetch() : check.refetch())} />
      </View>
    )
  }

  const record = baseline.data
  return (
    <Card title="Watchdog">
      <Headline result={result} />
      <Signals result={result} />
      {check.error ? (
        <Text style={{ color: colors.amber }}>
          The latest check failed: {check.error.message}. Showing the one before.
        </Text>
      ) : null}
      <Text style={{ color: colors.grey }}>
        Last checked {timeOfDay(result.timestamp)}.{' '}
        {watching ? 'Checks every 30 s while this screen is open.' : 'Paused.'}
      </Text>
      {record ? (
        <Text style={{ color: colors.grey }}>
          {record.origin === 'first-view'
            ? `Compared with the token as this phone first saw it (${timeOfDay(record.savedAt)}), not as it was at lock.`
            : `Compared with the token at lock (${timeOfDay(record.savedAt)}).`}
        </Text>
      ) : null}
      {watching ? (
        <TextLink label={check.isFetching ? 'Checking…' : 'Check now'} onPress={() => void check.refetch()} />
      ) : null}
      <CoingeckoAttribution />
    </Card>
  )
}

function Headline({ result }: { result: WatchResult }) {
  if (result.alarms.length === 0) {
    return (
      <Text style={{ color: colors.green, fontSize: 22, fontWeight: '700' }}>
        ✓ All quiet{result.missing.length > 0 ? ' on what could be checked' : ''}
      </Text>
    )
  }
  return (
    <View style={{ backgroundColor: '#fce8e6', borderRadius: 6, gap: 4, padding: 10 }}>
      <Text style={{ color: colors.red, fontSize: 22, fontWeight: '700' }}>
        ⚠ {result.alarms.length === 1 ? 'Alarm' : `${result.alarms.length} alarms`}
      </Text>
      {result.alarms.map((a) => (
        <Text key={a.type} style={{ color: colors.red }}>
          {a.message}
        </Text>
      ))}
    </View>
  )
}

function Signals({ result }: { result: WatchResult }) {
  const s = result.snapshot
  const alarmed = (type: AlarmType) => result.alarms.some((a) => a.type === type)
  return (
    <View style={{ gap: 8 }}>
      <Signal
        alarm={alarmed('PRICE_MOVE')}
        label="Price vs agreed rate"
        note={`${nairaRate(s.ngnPerToken)} now, ${nairaRate(s.agreedNgnPerToken)} agreed`}
        value={signed(s.priceChangePct)}
      />
      {s.isStable ? (
        <Text style={{ color: colors.grey }}>Official stablecoin: only the naira price is watched.</Text>
      ) : (
        <>
          <Signal
            alarm={alarmed('LIQUIDITY_PULLED')}
            label="Liquidity vs baseline"
            note={
              s.liquidity
                ? `$${grouped(s.liquidity.currentUsd)} now, $${grouped(s.liquidity.baselineUsd)} before`
                : null
            }
            value={s.liquidity ? signed(s.liquidity.changePct) : null}
          />
          <Signal
            alarm={alarmed('WHALE_SELLING')}
            label="Top holders"
            note={
              s.holders
                ? `${s.holders.watched} watched${s.holders.unseen ? `, ${s.holders.unseen} no longer listed` : ''}, pools excluded`
                : null
            }
            value={
              s.holders
                ? s.holders.worstDropPct > 0
                  ? `biggest drop ${s.holders.worstDropPct}%`
                  : 'none reduced'
                : null
            }
          />
          <Signal
            alarm={alarmed('AUTHORITY_CHANGED')}
            label="Authorities"
            note={
              s.authorities ? `mint ${authority(s.authorities.mint)}, freeze ${authority(s.authorities.freeze)}` : null
            }
            value={s.authorities ? (s.authorities.changed.length ? 'changed' : 'unchanged') : null}
          />
        </>
      )}
    </View>
  )
}

function Signal({
  label,
  value,
  note,
  alarm,
}: {
  label: string
  value: string | null
  note: string | null
  alarm: boolean
}) {
  const color = alarm ? colors.red : value === null ? colors.grey : colors.green
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '600' }}>{label}</Text>
        <Text style={{ color, flexShrink: 1, fontWeight: '700', textAlign: 'right' }}>{value ?? 'couldn’t check'}</Text>
      </View>
      {note ? <Text style={{ color: colors.grey }}>{note}</Text> : null}
    </View>
  )
}

/** Every alarm this phone has seen for the trade, newest first. */
export function AlarmHistory({ trade }: { trade: string }) {
  const history = useAlarmHistory(trade)
  if (!history.data?.length) return null
  return (
    <Card title="Alarm history">
      {[...history.data].reverse().map((e) => (
        <View key={`${e.type}-${e.raisedAt}`}>
          <Text style={{ color: e.clearedAt ? colors.grey : colors.red }}>{e.message}</Text>
          <Text style={{ color: colors.grey, fontSize: 12 }}>
            Raised {timeOfDay(e.raisedAt)} ·{' '}
            {e.clearedAt ? `cleared ${timeOfDay(e.clearedAt)}` : `last seen ${timeOfDay(e.lastSeenAt)}`}
          </Text>
        </View>
      ))}
      <CoingeckoAttribution />
    </Card>
  )
}
