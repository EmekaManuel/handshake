import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OFFER_TTL_SECS, RateMessage, encodeRequote, nextStep, parseRequote, settle, toRate } from './requote'

const TRADE = 'EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh'
const OTHER = 'HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX'
const say = (by: RateMessage['by'], rate: number, at: number): RateMessage => ({ by, rate: toRate(rate), at })

test('a memo round-trips, and only for its own trade', () => {
  const memo = encodeRequote(TRADE, toRate(1650.5))
  assert.equal(parseRequote(`[110] ${memo}`, TRADE), '1650.500000')
  assert.equal(parseRequote(memo, OTHER), null)
  assert.equal(parseRequote('handshake:v1;ref=abc;ngn=1650', TRADE), null)
  assert.equal(parseRequote(null, TRADE), null)
})

test('with nothing signed, the lock rate stands', () => {
  assert.deepEqual(settle(1600, [], 100), { ngnPerToken: 1600, agreedAt: null, pending: null })
})

test('one side alone changes nothing', () => {
  const s = settle(1600, [say('seller', 1700, 100), say('seller', 1710, 110)], 120)
  assert.equal(s.ngnPerToken, 1600)
  assert.equal(s.pending?.ngnPerToken, 1710)
  assert.equal(s.pending?.by, 'seller')
})

test('both signing the same rate agrees it', () => {
  const s = settle(1600, [say('seller', 1700, 100), say('buyer', 1700, 160)], 170)
  assert.deepEqual(s, { ngnPerToken: 1700, agreedAt: 160, pending: null })
})

test('a different rate is a counter-offer, which the first side can then accept', () => {
  const countered = settle(1600, [say('seller', 1700, 100), say('buyer', 1650, 110)], 120)
  assert.equal(countered.ngnPerToken, 1600)
  assert.equal(countered.pending?.by, 'buyer')
  const accepted = settle(1600, [say('seller', 1700, 100), say('buyer', 1650, 110), say('seller', 1650, 120)], 130)
  assert.equal(accepted.ngnPerToken, 1650)
})

test('a stale offer lapses and cannot be accepted', () => {
  const late = 100 + OFFER_TTL_SECS + 1
  assert.equal(settle(1600, [say('seller', 1700, 100)], late).pending, null)
  assert.equal(settle(1600, [say('seller', 1700, 100), say('buyer', 1700, late)], late).ngnPerToken, 1600)
})

test('the latest agreement wins', () => {
  const s = settle(
    1600,
    [say('seller', 1700, 1), say('buyer', 1700, 2), say('buyer', 1500, 3), say('seller', 1500, 4)],
    5,
  )
  assert.equal(s.ngnPerToken, 1500)
})

test('what to do next: offer, accept, or wait', () => {
  const pending = settle(1600, [say('seller', 1700, 100)], 110).pending
  assert.equal(nextStep('buyer', pending, 1705).kind, 'accept')
  assert.equal(nextStep('seller', pending, 1705).kind, 'waiting')
  // The market has moved more than 1.5% from the offer: a fresh one makes more sense.
  assert.deepEqual(nextStep('buyer', pending, 1800), { kind: 'offer', rate: toRate(1800) })
  assert.equal(nextStep('seller', null, 1705).kind, 'offer')
})
