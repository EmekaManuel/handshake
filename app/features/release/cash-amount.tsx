import { AmountDisplay } from '@/components/ds/amount-display'
import { Attribution } from '@/components/ds/attribution'
import { Card } from '@/components/ds/card'
import { Trade } from '@/features/escrow/escrow-client'
import { TradeTerms } from '@/features/escrow/use-trades'
import { tradeSymbol, tradeTokens } from '@/features/trade/use-requote'
import { nairaRate, tokens } from '@/utils/format'

/** The cash that changes hands at the agreed rate. Nothing is shown rather than a guess. */
export function CashAmount({ label, trade, terms }: { label: string; trade: Trade; terms: TradeTerms | undefined }) {
  const amount = tradeTokens(trade)
  if (amount === null || !terms) return null
  return (
    <Card>
      <AmountDisplay
        detail={`${tokens(amount)} ${tradeSymbol(trade)} at ${nairaRate(terms.ngnPerToken)} per token, the agreed rate`}
        label={label}
        naira={amount * terms.ngnPerToken}
        size="md"
      />
      <Attribution />
    </Card>
  )
}
