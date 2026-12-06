import assert from 'node:assert/strict'
import { test } from 'node:test'
import { errorDetails, formatError } from '../../utils/format-error'
import { alarmMessage, riskReason } from '../../utils/market-copy'

const says = (message: string, expected: RegExp) => assert.match(formatError(new Error(message)), expected)

test('wallet refusals are explained', () => {
  says('-3/sign request declined', /declined in your wallet/)
  says('-1/authorization request failed', /didn’t approve/)
  says('Found no installed wallet that supports the mobile wallet protocol.', /Install a Solana wallet/)
  says('java.util.concurrent.CancellationException', /closed early/)
  says('-2/payloads invalid for signing', /wallet request expired/)
})

test('devnet trouble is explained', () => {
  says('failed to get recent blockhash: TypeError: Network request failed', /Check your connection/)
  says('429 Too Many Requests: {"jsonrpc":"2.0"}', /service is busy/)
  says('Signature has expired: block height exceeded.', /expired/)
})

test('unknown errors stay in Details and known errors give a next step', () => {
  const raw = 'Unknown RPC error with program logs'
  const error = new Error(raw)
  assert.equal(errorDetails(error), raw)
  assert.equal(formatError(error, 'Check your connection and retry.'), 'Check your connection and retry.')
  says('Not enough practice USDT for this trade.', /short of practice money/)
  says('Sent, but devnet has not confirmed it yet.', /Check the trade before trying again/)
})

test('old market messages keep the warning and useful figures in plain language', () => {
  assert.match(alarmMessage('PRICE_MOVE', 'Price is 4.2% below the agreed rate.'), /4.2% below what you agreed/)
  assert.match(
    alarmMessage('LIQUIDITY_PULLED', 'Test alarm: liquidity down 82% in 4 minutes.'),
    /^Test alarm. Trading funds dropped 82%/,
  )
  assert.match(riskReason('The top 10 holders own 80% of the supply.'), /80% of this coin. Keep the amount small/)
  assert.match(riskReason('Unknown mint authority result'), /choose another coin/)
})

test('the server client gives up, and never returns an unreadable reply', async (t) => {
  process.env.EXPO_PUBLIC_API_URL = 'https://api.test'
  const { REQUEST_TIMEOUT_MS, apiGet } = await import('../../utils/api')
  const reply = (body: string, status = 200) =>
    t.mock.method(globalThis, 'fetch', async () => new Response(body, { status }))

  reply('{"ok":true}')
  assert.deepEqual(await apiGet('/x'), { ok: true })
  reply('<html>', 200)
  await assert.rejects(apiGet('/x'), /couldn’t be read/)
  reply('A server error has occurred', 500)
  await assert.rejects(apiGet('/x'), /returned an error \(500\)/)
  reply('{"error":{"message":"Try again tomorrow."}}', 429)
  await assert.rejects(apiGet('/x'), /Try again tomorrow/)

  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(globalThis, 'fetch', (_: unknown, init: RequestInit) => {
    return new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))))
  })
  const hung = assert.rejects(apiGet('/x'), /took too long/)
  t.mock.timers.tick(REQUEST_TIMEOUT_MS)
  await hung
  const caller = new AbortController()
  const cancelled = assert.rejects(apiGet('/x', caller.signal), /Cancelled/)
  caller.abort()
  await cancelled
})

test('a request that got no answer is retried; an answered refusal is not', async () => {
  const { ApiError, UnreachableError, retryUnreachable } = await import('../../utils/api')
  let calls = 0
  const blockedTwice = async () => {
    if (++calls < 3) throw new UnreachableError('blocked')
    return 'through'
  }
  assert.equal(await retryUnreachable(blockedTwice, 4, 0), 'through')
  assert.equal(calls, 3)
  calls = 0
  const down = async () => {
    calls++
    throw new UnreachableError('down')
  }
  await assert.rejects(retryUnreachable(down, 4, 0), /down/)
  assert.equal(calls, 4)
  calls = 0
  const refused = async () => {
    calls++
    throw new ApiError('refused')
  }
  await assert.rejects(retryUnreachable(refused, 4, 0), /refused/)
  assert.equal(calls, 1)
})
