import { REFERENCE_COIN_ID } from './constants.js'
import type { ChainTrade } from './escrow.js'
import type { AlarmPush, ExpoPush } from './expo-push.js'
import { findReplay, replayStep } from './replay.js'
import type { CoinGecko } from './types.js'
import { runWatch, type Alarm, type AlarmType, type WatchResult } from './watch.js'
import type { AlarmState, Registration, WatchStore } from './watch-store.js'

export interface BackgroundWatch {
  store: WatchStore
  push: ExpoPush
  readTrade: (address: string) => Promise<ChainTrade | null>
  cronSecret: string
}

const MINUTE = 60_000
const REARM_MS = 5 * MINUTE
const SIGNALS: AlarmType[] = ['PRICE_MOVE', 'LIQUIDITY_PULLED', 'WHALE_SELLING', 'AUTHORITY_CHANGED']

export function newAlarms(previous: AlarmState, result: Pick<WatchResult, 'alarms' | 'missing'>, now: number) {
  const state: AlarmState = { ...previous }
  const raised: Alarm[] = []
  for (const type of SIGNALS) {
    const alarm = result.alarms.find((entry) => entry.type === type)
    const since = previous[type]
    if (alarm) {
      if (since === undefined || (since !== null && now - since >= REARM_MS)) raised.push(alarm)
      state[type] = null
    } else if (result.missing.includes(type)) {
      // A missing reading breaks the continuous clear window.
      if (since !== undefined) state[type] = null
    } else if (since === null) {
      state[type] = now
    }
  }
  return { state, raised }
}

export const stillLocked = (trade: ChainTrade | null, now: number): trade is ChainTrade =>
  trade !== null && trade.expiryTs >= Math.floor(now / 1000)

async function deliver(deps: BackgroundWatch, notifications: AlarmPush[], now: number) {
  if (!notifications.length) return { sent: 0, failed: 0 }
  const results = await deps.push.send(notifications)
  let sent = 0
  let failed = 0
  await Promise.all(notifications.map(async (notification, index) => {
    const result = results[index]
    if (result?.status === 'accepted') {
      sent++
      await deps.store.saveReceipt({ id: result.id, token: notification.to }, now)
    } else if (result?.status === 'unregistered') {
      await deps.store.removeToken(notification.to)
    } else {
      failed++
    }
  }))
  return { sent, failed }
}

async function processReceipts(deps: BackgroundWatch, now: number) {
  const batch = await deps.store.dueReceipts(now)
  if (!batch.length) return
  const outcomes = await deps.push.receipts(batch.map(({ id }) => id))
  await Promise.all(batch.map(({ id, token }) => {
    const outcome = outcomes[id]
    if (outcome === 'unregistered') return deps.store.removeToken(token)
    if (outcome) return deps.store.resolveReceipt(id)
    return deps.store.deferReceipt(id, now + 5 * MINUTE)
  }))
}

/** Accelerate the recorded timeline to its first liquidity alarm (or first available alarm). */
function replayAlarm(id: string): Alarm | undefined {
  const replay = findReplay(id)
  if (!replay) return undefined
  let first: Alarm | undefined
  for (let step = 1; step < replay.steps.length; step++) {
    const { alarms } = replayStep(replay, step)
    first ??= alarms[0]
    const liquidity = alarms.find(({ type }) => type === 'LIQUIDITY_PULLED')
    if (liquidity) return liquidity
  }
  return first
}

async function checkTrade(cg: CoinGecko, deps: BackgroundWatch, trade: string, rows: Registration[], now: number) {
  if (!stillLocked(await deps.readTrade(trade), now)) {
    await deps.store.removeTrade(trade)
    return { sent: 0, failed: 0 }
  }

  const timestamp = new Date(now).toISOString()
  let sent = 0
  let failed = 0
  // Replay tests belong to the phone that asked for one.
  for (const row of rows) {
    if (!row.replay) continue
    const alarm = replayAlarm(row.replay)
    const result = await deliver(deps, alarm ? [{ to: row.token, trade, alarm, timestamp, demo: true }] : [], now)
      .catch(() => ({ sent: 0, failed: 1 }))
    sent += result.sent
    failed += result.failed
    if (!result.failed) await deps.store.removeDemo(row.id, row.nextAt)
  }

  const live = rows.filter((row) => !row.replay)
  if (live.some((row) => row.nextAt <= now)) {
    // The seller phone has the lock baseline. A buyer's first-view baseline is available sooner on some trades.
    const lock = live.find((row) => row.role === 'seller') ?? live[0]!
    const { baseline } = lock
    const latest = live.reduce((best, row) =>
      row.baseline.mint === baseline.mint && row.agreedAt > best.agreedAt ? row : best, lock)
    const result = await runWatch(cg, {
      mint: baseline.mint,
      baseline,
      agreedNgnPerToken: latest.rate,
      referenceCoinId: REFERENCE_COIN_ID,
      now: new Date(now),
    }).catch(() => null)
    if (!result) failed++
    if (result) {
      await deps.store.saveVerdict(trade, {
        checkedAt: result.snapshot.takenAt,
        alarms: result.alarms,
        missing: result.missing,
      })
    }
    const verdict = result ?? { alarms: [], missing: SIGNALS }
    const { state, raised } = newAlarms(await deps.store.alarmState(trade), verdict, now)
    if (raised.length && !stillLocked(await deps.readTrade(trade), now)) {
      await deps.store.removeTrade(trade)
      return { sent, failed }
    }
    const deliveries = await deliver(deps, raised.flatMap((alarm) =>
      [...new Set(live.map(({ token }) => token))].map((to) => ({ to, trade, alarm, timestamp, demo: false })),
    ), now)
    sent += deliveries.sent
    failed += deliveries.failed
    if (deliveries.sent || !deliveries.failed) await deps.store.setAlarmState(trade, state)
    await deps.store.deferLive(trade, (Math.floor(now / MINUTE) + 1) * MINUTE)
  }
  return { sent, failed }
}

export async function runBackgroundWatch(cg: CoinGecko, deps: BackgroundWatch, now: number) {
  const owner = await deps.store.acquire(now)
  if (!owner) return { checked: 0, sent: 0, failed: 0, skipped: true }
  try {
    await deps.store.prune(now)
    const grouped = new Map<string, Registration[]>()
    for (const row of await deps.store.due(now)) {
      const group = grouped.get(row.trade) ?? []
      group.push(row)
      grouped.set(row.trade, group)
    }
    const [receiptResult, ...checks] = await Promise.allSettled([
      processReceipts(deps, now),
      ...[...grouped].map(([trade, rows]) => checkTrade(cg, deps, trade, rows, now)),
    ])
    let sent = 0
    let failed = receiptResult?.status === 'rejected' ? 1 : 0
    for (const check of checks) {
      if (check.status === 'rejected') failed++
      else if (check.value) {
        sent += check.value.sent
        failed += check.value.failed
      }
    }
    return { checked: grouped.size, sent, failed, skipped: false }
  } finally {
    await deps.store.release(owner)
  }
}
