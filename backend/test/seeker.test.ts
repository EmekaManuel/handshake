import { Keypair } from '@solana/web3.js'
import { expect, test, vi } from 'vitest'
import { createApp } from '../src/routes.js'
import { stubCg } from './helpers.js'

const wallet = Keypair.generate().publicKey.toBase58()

test('reports a Seeker holder, a non-holder and an unreadable result without claiming anything else', async () => {
  const seeker = vi.fn<(w: string) => Promise<boolean | null>>()
  const app = createApp(stubCg(), { seeker })
  seeker.mockResolvedValueOnce(true)
  expect(await (await app.request(`/api/seeker?address=${wallet}`)).json()).toMatchObject({ address: wallet, seekerVerified: true })
  seeker.mockResolvedValueOnce(false)
  expect(await (await app.request(`/api/seeker?address=${wallet}`)).json()).toMatchObject({ seekerVerified: false })
  seeker.mockResolvedValueOnce(null)
  expect(await (await app.request(`/api/seeker?address=${wallet}`)).json()).toMatchObject({ seekerVerified: null })
})

test('answers unknown when no mainnet RPC is configured and rejects a bad address', async () => {
  const app = createApp(stubCg())
  expect(await (await app.request(`/api/seeker?address=${wallet}`)).json()).toMatchObject({ seekerVerified: null })
  expect((await app.request('/api/seeker?address=nope')).status).toBe(400)
})
