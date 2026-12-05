import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { PublicKey } from '@solana/web3.js'
import bs58 from 'bs58'
import { useState } from 'react'
import { Button, ButtonVariant } from '@/components/ds/button'
import { Loading, Note } from '@/components/ds/card'
import { FullScreen } from '@/components/ds/full-screen'
import { ReleaseQr } from '@/components/ds/release-qr'
import { Trade } from '@/features/escrow/escrow-client'
import { TradeTerms } from '@/features/escrow/use-trades'
import { clock } from '@/utils/format'
import { useNow } from '@/utils/use-now'
import { verifySignedMessage } from '@/utils/verify-signed-message'
import { CashAmount } from './cash-amount'
import { RELEASE_REFRESH_SECS, currentCode, encodeReleasePayload, releaseMessage, releaseTimes } from './release-qr'

const nowSecs = () => Math.floor(Date.now() / 1000)

const signingProblem = (error: Error) =>
  /declined/i.test(error.message)
    ? 'You declined the request in your wallet, so there is no code yet.'
    : `Couldn’t sign the code. ${error.message}`

/** The buyer's half of the handshake: sign short-lived codes in the wallet and show the one whose turn it is. */
export function BuyerRelease({
  trade,
  terms,
  alarming,
  variant,
}: {
  trade: Trade
  terms: TradeTerms | undefined
  alarming: boolean
  variant: ButtonVariant
}) {
  const { signMessages } = useMobileWallet()
  const [open, setOpen] = useState(false)
  const now = useNow()
  const sign = useMutation({
    mutationFn: async () => {
      const buyer = new PublicKey(trade.buyer).toBytes()
      const times = releaseTimes(nowSecs())
      const messages = times.map((ts) => releaseMessage(trade.address, ts))
      const signed = await signMessages(messages)
      return times.map((ts, i) => {
        // Throws if the wallet signed with any account but this trade's buyer.
        const signature = bs58.decode(
          verifySignedMessage({ message: messages[i]!, publicKey: buyer, signed: signed[i]! }),
        )
        return { ts, text: encodeReleasePayload({ trade: trade.address, buyer: trade.buyer, ts, signature }) }
      })
    },
  })
  const codes = sign.data ?? []
  const code = currentCode(codes, now)
  const next = code ? Math.max(0, code.ts + RELEASE_REFRESH_SECS - now) : 0

  function show() {
    setOpen(true)
    if (!sign.isPending && !currentCode(codes, nowSecs())) sign.mutate()
  }

  return (
    <>
      <Button icon="scan" onPress={show} title="Show release QR" variant={variant} />
      <FullScreen
        actions={
          <>
            {!code && !sign.isPending ? (
              <Button icon="refresh" onPress={() => sign.mutate()} title="Sign a new code" />
            ) : null}
            <Button onPress={() => setOpen(false)} size="md" title="Close" variant="ghost" />
          </>
        }
        onClose={() => setOpen(false)}
        title="Release code"
        visible={open}
      >
        {alarming ? (
          <Note tone="alarm">The watchdog raised an alarm on this trade. Check it before you pay.</Note>
        ) : null}
        {sign.isPending ? (
          <Loading label="Waiting for your wallet to sign…" />
        ) : code ? (
          <ReleaseQr
            countdown={code === codes.at(-1) ? `Runs out in ${clock(next)}` : `New code in ${clock(next)}`}
            signer={trade.buyer}
            value={code.text}
          />
        ) : sign.error ? (
          <Note tone="alarm">{signingProblem(sign.error)}</Note>
        ) : (
          <Note icon="clock" tone="neutral">
            The last code has run out. Sign a new one when the seller is ready to scan.
          </Note>
        )}
        <CashAmount label="You pay the seller, in cash" terms={terms} trade={trade} />
        <Note icon="check" tone="neutral">
          Stay together until this phone shows Released.
        </Note>
      </FullScreen>
    </>
  )
}
