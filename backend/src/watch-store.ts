import { randomUUID } from 'node:crypto'
import type { Baseline } from './types.js'
import type { AlarmType } from './watch.js'
import type { WidgetVerdict } from './widget.js'

export type WatchRole = 'buyer' | 'seller'
export type AlarmState = Partial<Record<AlarmType, number | null>>

export interface Registration {
  id: string
  trade: string
  role: WatchRole
  token: string
  baseline: Baseline
  rate: number
  agreedAt: number
  replay: string | null
  nextAt: number
  expiresAt: number
}

export interface Receipt {
  id: string
  token: string
}

export interface WatchStore {
  takeRegistration(wallet: string, now: number): Promise<boolean>
  save(registration: Registration): Promise<void>
  hasTrade(trade: string): Promise<boolean>
  due(now: number): Promise<Registration[]>
  deferLive(trade: string, until: number): Promise<void>
  removeDemo(id: string, nextAt: number): Promise<void>
  removeTrade(trade: string): Promise<void>
  removeToken(token: string): Promise<void>
  alarmState(trade: string): Promise<AlarmState>
  setAlarmState(trade: string, state: AlarmState): Promise<void>
  latestVerdict(trade: string): Promise<WidgetVerdict | null>
  saveVerdict(trade: string, verdict: WidgetVerdict): Promise<void>
  acquire(now: number): Promise<string | null>
  release(owner: string): Promise<void>
  saveReceipt(receipt: Receipt, now: number): Promise<void>
  dueReceipts(now: number): Promise<Receipt[]>
  resolveReceipt(id: string): Promise<void>
  deferReceipt(id: string, until: number): Promise<void>
  prune(now: number): Promise<void>
}

/** D1 REST API uses the same SQLite schema as the local integration test. */
export function createD1Query(args: { account: string; database: string; token: string }): Query {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(args.account)}/d1/database/${encodeURIComponent(args.database)}/query`
  return async <T>(sql: string, params: Param[] = []) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${args.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params: params.map(String) }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) throw new Error(`Watch database returned HTTP ${response.status}`)
    const body = (await response.json()) as { success?: boolean; result?: { success?: boolean; results?: T[] }[] }
    const result = body.result?.[0]
    if (!body.success || !result?.success) throw new Error('Watch database query failed')
    return result.results ?? []
  }
}

type Param = string | number
export type Query = <T>(sql: string, params?: Param[]) => Promise<T[]>

const MINUTE = 60_000

export function createWatchStore(query: Query): WatchStore {
  return {
    async takeRegistration(wallet, now) {
      const window = Math.floor(now / MINUTE)
      const rows = await query(
        `INSERT INTO watch_limits VALUES (?, ?, 1)
         ON CONFLICT(wallet) DO UPDATE SET window = excluded.window,
           count = CASE WHEN watch_limits.window = excluded.window THEN watch_limits.count + 1 ELSE 1 END
         WHERE watch_limits.window < excluded.window OR watch_limits.count < 8 RETURNING wallet`,
        [wallet, window],
      )
      return rows.length > 0
    },

    async save(row) {
      await query(
        `INSERT INTO watch_registrations VALUES (?, ?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?, ?)
         ON CONFLICT(id) DO UPDATE SET token = excluded.token, baseline = excluded.baseline,
           rate = excluded.rate, agreed_at = excluded.agreed_at, replay = excluded.replay,
           next_at = excluded.next_at, expires_at = excluded.expires_at`,
        [row.id, row.trade, row.role, row.token, JSON.stringify(row.baseline), row.rate, row.agreedAt, row.replay ?? '', row.nextAt, row.expiresAt],
      )
    },

    async hasTrade(trade) {
      return (await query('SELECT 1 FROM watch_registrations WHERE trade = ? LIMIT 1', [trade])).length > 0
    },

    async due(now) {
      const rows = await query<Omit<Registration, 'baseline'> & { baseline: string }>(
        `SELECT id, trade, role, token, baseline, rate, agreed_at AS agreedAt, replay,
           next_at AS nextAt, expires_at AS expiresAt
         FROM watch_registrations WHERE
           trade IN (SELECT trade FROM watch_registrations WHERE next_at <= ?
             GROUP BY trade ORDER BY MIN(next_at) LIMIT 20)
           AND (replay IS NULL OR next_at <= ?)`,
        [now, now],
      )
      return rows.map((row) => ({ ...row, baseline: JSON.parse(row.baseline) as Baseline }))
    },

    async deferLive(trade, until) {
      await query('UPDATE watch_registrations SET next_at = ? WHERE trade = ? AND replay IS NULL', [until, trade])
    },

    async removeDemo(id, nextAt) {
      await query('DELETE FROM watch_registrations WHERE id = ? AND next_at = ?', [id, nextAt])
    },

    async removeTrade(trade) {
      await query('DELETE FROM watch_registrations WHERE trade = ?', [trade])
      await query('DELETE FROM watch_state WHERE trade = ?', [trade])
      await query('DELETE FROM watch_widget_verdicts WHERE trade = ?', [trade])
    },

    async removeToken(token) {
      await query('DELETE FROM watch_registrations WHERE token = ?', [token])
      await query('DELETE FROM watch_receipts WHERE token = ?', [token])
    },

    async alarmState(trade) {
      const rows = await query<{ alarms: string }>('SELECT alarms FROM watch_state WHERE trade = ?', [trade])
      return rows[0] ? (JSON.parse(rows[0].alarms) as AlarmState) : {}
    },

    async setAlarmState(trade, state) {
      await query(
        'INSERT INTO watch_state VALUES (?, ?) ON CONFLICT(trade) DO UPDATE SET alarms = excluded.alarms',
        [trade, JSON.stringify(state)],
      )
    },

    async latestVerdict(trade) {
      const rows = await query<{ verdict: string }>('SELECT verdict FROM watch_widget_verdicts WHERE trade = ?', [trade])
      return rows[0] ? (JSON.parse(rows[0].verdict) as WidgetVerdict) : null
    },

    async saveVerdict(trade, verdict) {
      await query(
        'INSERT INTO watch_widget_verdicts VALUES (?, ?) ON CONFLICT(trade) DO UPDATE SET verdict = excluded.verdict',
        [trade, JSON.stringify(verdict)],
      )
    },

    async acquire(now) {
      const owner = randomUUID()
      const rows = await query(
        `INSERT INTO watch_runner VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET owner = excluded.owner, until = excluded.until
         WHERE watch_runner.until <= ? RETURNING id`,
        [owner, now + 150_000, now],
      )
      return rows.length ? owner : null
    },

    async release(owner) {
      await query('DELETE FROM watch_runner WHERE owner = ?', [owner])
    },

    async saveReceipt({ id, token }, now) {
      await query('INSERT OR IGNORE INTO watch_receipts VALUES (?, ?, ?, ?)', [id, token, now + 15 * MINUTE, now + 1440 * MINUTE])
    },

    dueReceipts(now) {
      return query<Receipt>(
        'SELECT id, token FROM watch_receipts WHERE next_at <= ? AND expires_at > ? ORDER BY next_at LIMIT 100',
        [now, now],
      )
    },

    async resolveReceipt(id) {
      await query('DELETE FROM watch_receipts WHERE id = ?', [id])
    },

    async deferReceipt(id, until) {
      await query('UPDATE watch_receipts SET next_at = ? WHERE id = ?', [until, id])
    },

    async prune(now) {
      await query('DELETE FROM watch_receipts WHERE expires_at <= ?', [now])
      await query('DELETE FROM watch_registrations WHERE expires_at <= ?', [now])
      await query('DELETE FROM watch_state WHERE NOT EXISTS (SELECT 1 FROM watch_registrations WHERE watch_registrations.trade = watch_state.trade)')
      await query('DELETE FROM watch_widget_verdicts WHERE NOT EXISTS (SELECT 1 FROM watch_registrations WHERE watch_registrations.trade = watch_widget_verdicts.trade)')
      await query('DELETE FROM watch_limits WHERE window < ?', [Math.floor(now / MINUTE) - 1440])
    },
  }
}
