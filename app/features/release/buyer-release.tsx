import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, ButtonVariant } from '@/components/ds/button'
import { Loading, Note, Problem } from '@/components/ds/card'
import { FullScreen } from '@/components/ds/full-screen'
import { ReleaseQr } from '@/components/ds/release-qr'
import { Trade } from '@/features/escrow/escrow-client'
import { TradeTerms } from '@/features/escrow/use-trades'
import { clock } from '@/utils/format'
import { useNow } from '@/utils/use-now'
import { CashAmount } from './cash-amount'
import { RELEASE_REFRESH_SECS, currentCode, releaseTimes } from './release-qr'
import { useSignReleaseCodes } from './use-sign-release-codes'

const nowSecs = () => Math.floor(Date.now() / 1000)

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
  const signReleaseCodes = useSignReleaseCodes(trade)
  const [open, setOpen] = useState(false)
  const now = useNow()
  const sign = useMutation({
    mutationFn: () => signReleaseCodes(releaseTimes(nowSecs())),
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
      <Button icon="scan" onPress={show} title="Show buyer code" variant={variant} />
      <FullScreen
        actions={
          <>
            {!code && !sign.isPending ? (
              <Button icon="refresh" onPress={() => sign.mutate()} title="Get a new code" />
            ) : null}
            <Button onPress={() => setOpen(false)} size="md" title="Close" variant="ghost" />
          </>
        }
        onClose={() => setOpen(false)}
        title="Buyer code"
        visible={open}
      >
        {alarming ? <Note tone="alarm">There’s an alarm on this trade. Check it before you pay.</Note> : null}
        {sign.isPending ? (
          <Loading label="Confirm in your wallet…" />
        ) : code ? (
          <ReleaseQr
            countdown={code === codes.at(-1) ? `Runs out in ${clock(next)}` : `New code in ${clock(next)}`}
            signer={trade.buyer}
            value={code.text}
          />
        ) : sign.error ? (
          <Problem
            error={sign.error}
            message="Couldn’t make the buyer code. Retry and confirm in your wallet."
            onRetry={() => sign.mutate()}
          />
        ) : (
          <Note icon="clock" tone="neutral">
            The code expired. Get a new one when the seller is ready.
          </Note>
        )}
        <CashAmount label="You pay the seller in cash" terms={terms} trade={trade} />
        <Note icon="check" tone="neutral">
          Stay together until this phone shows Coins sent.
        </Note>
      </FullScreen>
    </>
  )
}
