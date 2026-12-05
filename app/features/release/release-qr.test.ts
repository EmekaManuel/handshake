import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import {
  CheckId,
  RELEASE_REFRESH_SECS,
  RELEASE_TTL_SECS,
  currentCode,
  encodeReleasePayload,
  parseReleasePayload,
  releaseMessage,
  releaseTimes,
  verifyRelease,
} from './release-qr'

const NOW = 1_796_500_000
const buyer = Keypair.generate()
const stranger = Keypair.generate()
const TRADE = Keypair.generate().publicKey.toBase58()
const OTHER_TRADE = Keypair.generate().publicKey.toBase58()
const BUYER = buyer.publicKey.toBase58()

function code(over: { trade?: string; claims?: string; signer?: Keypair; ts?: number } = {}) {
  const trade = over.trade ?? TRADE
  const ts = over.ts ?? NOW
  const signer = over.signer ?? buyer
  const signature = nacl.sign.detached(releaseMessage(trade, ts), signer.secretKey)
  return encodeReleasePayload({ trade, buyer: over.claims ?? signer.publicKey.toBase58(), ts, signature })
}

const verify = (text: string, over: { onChain?: { buyer: string } | null; now?: number } = {}) =>
  verifyRelease(text, {
    trade: TRADE,
    onChain: over.onChain === undefined ? { buyer: BUYER } : over.onChain,
    now: over.now ?? NOW,
  })

const failed = (verdict: ReturnType<typeof verify>): CheckId[] =>
  verdict.checks.filter((c) => c.state === 'failed').map((c) => c.id)

const edit = (text: string, change: Record<string, unknown>) => JSON.stringify({ ...JSON.parse(text), ...change })

test('the signed message is the one in the protocol', () => {
  assert.equal(new TextDecoder().decode(releaseMessage(TRADE, 42)), `handshake:v1:${TRADE}:42`)
})

test('a valid code passes every check', () => {
  const verdict = verify(code(), { now: NOW + 30 })
  assert.equal(verdict.ok, true)
  assert.ok(verdict.checks.every((c) => c.state === 'passed' && c.problem === null))
  assert.equal(verdict.payload?.buyer, BUYER)
})

test('wrong signer: a stranger signing in the buyer’s name is refused', () => {
  const verdict = verify(code({ signer: stranger, claims: BUYER }))
  assert.equal(verdict.ok, false)
  assert.deepEqual(failed(verdict), ['signature'])
})

test('wrong signer: a stranger signing as themselves is refused', () => {
  const verdict = verify(code({ signer: stranger }))
  assert.equal(verdict.ok, false)
  assert.deepEqual(failed(verdict), ['buyer', 'signature'])
})

test('wrong trade: a code the buyer signed for another trade is refused', () => {
  const verdict = verify(code({ trade: OTHER_TRADE }))
  assert.equal(verdict.ok, false)
  assert.deepEqual(failed(verdict), ['trade'])
})

test('wrong trade: relabelling that code for this trade breaks the signature', () => {
  assert.deepEqual(failed(verify(edit(code({ trade: OTHER_TRADE }), { trade: TRADE }))), ['signature'])
})

test('expired: good to the 120th second, refused after it', () => {
  assert.equal(verify(code(), { now: NOW + RELEASE_TTL_SECS }).ok, true)
  const late = verify(code(), { now: NOW + RELEASE_TTL_SECS + 1 })
  assert.equal(late.ok, false)
  assert.deepEqual(failed(late), ['time'])
})

test('a code dated too far ahead is refused too', () => {
  assert.deepEqual(failed(verify(code({ ts: NOW + RELEASE_TTL_SECS + 1 }))), ['time'])
})

test('tampered signature: one changed byte is refused', () => {
  const sig = bs58.decode(JSON.parse(code()).sig)
  sig[0] = sig[0]! ^ 1
  const verdict = verify(edit(code(), { sig: bs58.encode(sig) }))
  assert.equal(verdict.ok, false)
  assert.deepEqual(failed(verdict), ['signature'])
})

test('tampered time: an old code can’t be redated', () => {
  assert.deepEqual(failed(verify(edit(code({ ts: NOW - 600 }), { ts: NOW }))), ['signature'])
})

test('a closed trade releases nothing', () => {
  const verdict = verify(code(), { onChain: null })
  assert.equal(verdict.ok, false)
  assert.deepEqual(failed(verdict), ['locked'])
  assert.equal(verdict.checks.find((c) => c.id === 'signature')?.state, 'unchecked')
})

test('anything that isn’t a release code is refused', () => {
  const bad = [
    '',
    'handshake://trade/abc',
    BUYER,
    'null',
    '{}',
    edit(code(), { v: 2 }),
    edit(code(), { ts: String(NOW) }),
    edit(code(), { sig: 'abc' }),
    edit(code(), { buyer: '0OIl' }),
    edit(code(), { note: 'x'.repeat(2000) }),
  ]
  for (const text of bad) {
    assert.equal(parseReleasePayload(text), null, text.slice(0, 60))
    const verdict = verify(text)
    assert.equal(verdict.ok, false)
    assert.deepEqual(failed(verdict), ['code'])
  }
})

test('codes take turns, and run out after the last one', () => {
  const codes = releaseTimes(NOW).map((ts) => ({ ts }))
  assert.deepEqual(
    codes.map((c) => c.ts - NOW),
    [0, 90, 180],
  )
  assert.equal(currentCode(codes, NOW - 5)?.ts, NOW)
  assert.equal(currentCode(codes, NOW + 89)?.ts, NOW)
  assert.equal(currentCode(codes, NOW + 90)?.ts, NOW + 90)
  assert.equal(currentCode(codes, NOW + 269)?.ts, NOW + 180)
  assert.equal(currentCode(codes, NOW + 270), null)
  assert.equal(currentCode([], NOW), null)
})

test('the code on screen always has at least 30 seconds of life', () => {
  const codes = releaseTimes(NOW).map((ts) => ({ ts }))
  for (let now = NOW; currentCode(codes, now); now++)
    assert.ok(currentCode(codes, now)!.ts + RELEASE_TTL_SECS - now > RELEASE_TTL_SECS - RELEASE_REFRESH_SECS - 1)
})
