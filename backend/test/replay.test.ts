import { expect, it } from 'vitest'
import { createApp } from '../src/routes.js'
import { stubCg } from './helpers.js'

it('plays LIBRA through the live watchdog rules and reports unavailable signals', async () => {
  const app = createApp(stubCg())
  const baseline = await app.request('/api/replay/libra-20250215?t=0')
  expect(baseline.status).toBe(200)
  expect(await baseline.json()).toMatchObject({
    source: 'CoinGecko',
    replay: { symbol: 'LIBRA', step: 0, steps: 10 },
    alarms: [],
  })

  const changed = await app.request('/api/replay/libra-20250215?t=3')
  expect(await changed.json()).toMatchObject({
    replay: { step: 3, method: 'historical' },
    missing: ['WHALE_SELLING', 'AUTHORITY_CHANGED'],
    alarms: [{ type: 'PRICE_MOVE' }, { type: 'LIQUIDITY_PULLED' }],
  })

  const last = await app.request('/api/replay/libra-20250215?t=100')
  expect(await last.json()).toMatchObject({ replay: { step: 9 } })
  expect((await app.request('/api/replay/libra-20250215?t=-1')).status).toBe(400)
  expect((await app.request('/api/replay/missing')).status).toBe(404)
})
