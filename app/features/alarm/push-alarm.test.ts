import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alarmFromPush, recordPushedAlarm } from './push-alarm'

const price = { alarmType: 'PRICE_MOVE', message: 'Price moved', timestamp: '2026-12-06T10:00:00Z' }
const liquidity = { ...price, alarmType: 'LIQUIDITY_PULLED', message: 'Liquidity pulled' }

test('builds a cold-start alarm from a push even without local history', () => {
  const push = alarmFromPush({ ...liquidity, demo: true })
  assert.equal(push?.demo, true)
  assert.equal(push.event.type, 'LIQUIDITY_PULLED')
  assert.equal(push.event.clearedAt, null)
  assert.equal(alarmFromPush({ ...liquidity, alarmType: 'OTHER' }), null)
})

test('recording a remote alarm preserves other signals and deduplicates the same event', () => {
  const priceEvent = alarmFromPush(price)!.event
  const liquidityEvent = alarmFromPush(liquidity)!.event
  const history = recordPushedAlarm([priceEvent], liquidityEvent)
  assert.deepEqual(history, [priceEvent, liquidityEvent])
  assert.deepEqual(recordPushedAlarm(history, liquidityEvent), history)
})
