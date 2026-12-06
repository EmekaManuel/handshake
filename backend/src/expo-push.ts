import type { Alarm } from './watch.js'

export interface AlarmPush {
  to: string
  trade: string
  alarm: Alarm
  timestamp: string
  demo: boolean
}

export type Delivery =
  | { status: 'accepted'; id: string }
  | { status: 'unregistered' }
  | { status: 'retry' }

export interface ExpoPush {
  send(notifications: AlarmPush[]): Promise<Delivery[]>
  receipts(ids: string[]): Promise<Record<string, 'delivered' | 'unregistered' | 'failed'>>
}

type ExpoResult = {
  status: 'ok' | 'error'
  id?: string
  details?: { error?: string }
}

const titles: Record<Alarm['type'], string> = {
  PRICE_MOVE: 'Price changed',
  LIQUIDITY_PULLED: 'Harder to sell',
  WHALE_SELLING: 'Big holder selling',
  AUTHORITY_CHANGED: 'Coin rules changed',
}

const messages: Record<Alarm['type'], string> = {
  PRICE_MOVE: 'Check the new price before paying or sending coins.',
  LIQUIDITY_PULLED: 'Buyers pulled money out. Check the deal before paying or sending coins.',
  WHALE_SELLING: 'A big holder may be selling. Check the deal before paying or sending coins.',
  AUTHORITY_CHANGED: 'Pause and check if the creator can print or freeze coins.',
}

export const isExpoToken = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(value)

export function createExpoPush(accessToken?: string): ExpoPush {
  async function post<T>(route: string, body: unknown): Promise<T> {
    const response = await fetch(`https://exp.host/--/api/v2/push/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) throw new Error(`Expo Push returned HTTP ${response.status}`)
    const envelope = (await response.json()) as { data?: T }
    if (!envelope.data) throw new Error('Expo Push returned no delivery results')
    return envelope.data
  }

  return {
    async send(notifications) {
      const data = await post<ExpoResult[]>('send', notifications.map(({ to, trade, alarm, timestamp, demo }) => ({
        to,
        title: demo ? `Replay · ${titles[alarm.type]}` : titles[alarm.type],
        body: messages[alarm.type],
        channelId: 'handshake-alarm',
        priority: 'high',
        sound: 'handshake_alarm.wav',
        ttl: 300,
        data: { trade, alarmType: alarm.type, message: alarm.message, timestamp, demo },
      })))
      return notifications.map((_, index) => {
        const result = data[index]
        if (result?.status === 'ok' && result.id) return { status: 'accepted', id: result.id }
        return { status: result?.details?.error === 'DeviceNotRegistered' ? 'unregistered' : 'retry' }
      })
    },
    async receipts(ids) {
      const data = await post<Record<string, ExpoResult>>('getReceipts', { ids })
      return Object.fromEntries(Object.entries(data).map(([id, result]) => [
        id,
        result.status === 'ok' ? 'delivered' : result.details?.error === 'DeviceNotRegistered' ? 'unregistered' : 'failed',
      ]))
    },
  }
}
