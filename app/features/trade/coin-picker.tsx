import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { Sheet } from '@/components/ds/sheet'
import { T } from '@/components/ds/text'
import { WSOL_MINT } from '@/features/escrow/escrow-token'
import { control, radius, space, useTheme } from '@/theme'
import { Holding, apiGet } from '@/utils/api'
import { nairaTotal, tokens } from '@/utils/format'
import { SKR_MINT, USDT_MINT } from '@/utils/mints'

export const PASTE = 'paste'

/** Always on offer, so a first-time user with an empty wallet still has something to pick. */
const ALWAYS: { mint: string; symbol: string; name: string }[] = [
  { mint: USDT_MINT, symbol: 'USDT', name: 'Tether' },
  { mint: WSOL_MINT, symbol: 'SOL', name: 'Solana' },
  { mint: SKR_MINT, symbol: 'SKR', name: 'Seeker' },
]

/** The seller's coins with what they are worth in naira, then "Paste a coin address". */
export function CoinPicker({
  seller,
  value,
  onChange,
}: {
  seller: string | undefined
  value: string
  onChange: (value: string) => void
}) {
  const holdings = useQuery({
    queryKey: ['holdings', seller],
    queryFn: ({ signal }) => apiGet<{ holdings: Holding[] }>(`/api/holdings?address=${seller}`, signal),
    enabled: !!seller,
    staleTime: 60_000,
    retry: 0,
  })
  const held = holdings.data?.holdings ?? []
  const heldBy = new Map(held.map((h) => [h.mint, h]))
  // USDT, USDC, SOL and SKR first (the API already orders held ones), then anything else the wallet holds.
  const rows = [
    ...ALWAYS.map((a) => ({ ...a, held: heldBy.get(a.mint) })),
    ...held.filter((h) => !ALWAYS.some((a) => a.mint === h.mint)).map((h) => ({ mint: h.mint, symbol: h.symbol, name: h.name, held: h })),
  ]
  const [open, setOpen] = useState(false)
  const subtitleOf = (row: (typeof rows)[number]) =>
    row.held ? `You hold ${row.held.balance === null ? '' : tokens(row.held.balance) + ' '}· ${nairaTotal(row.held.valueNgn)}` : row.name
  const current = rows.find((row) => row.mint === value)
  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
  }
  return (
    <View style={{ gap: space[2] }}>
      <Field
        onPress={() => setOpen(true)}
        subtitle={value === PASTE ? 'For any coin on Solana' : current ? subtitleOf(current) : ''}
        title={value === PASTE ? 'Paste a coin address' : (current?.symbol ?? 'Choose a coin')}
      />
      {seller && holdings.isPending ? (
        <T color="ink-muted" v="caption">
          Looking at the coins in your wallet…
        </T>
      ) : null}
      <Sheet onClose={() => setOpen(false)} title="Choose a coin" visible={open}>
        {rows.map((row) => (
          <Row key={row.mint} onPress={() => pick(row.mint)} selected={value === row.mint} subtitle={subtitleOf(row)} title={row.symbol} />
        ))}
        <Row onPress={() => pick(PASTE)} selected={value === PASTE} subtitle="For any coin on Solana" title="Paste a coin address" />
      </Sheet>
    </View>
  )
}

/** The closed select: the chosen coin and a chevron. */
function Field({ title, subtitle, onPress }: { title: string; subtitle: string; onPress: () => void }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityHint="Opens the list of coins"
      accessibilityLabel={`Coin you’re selling: ${title}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? c['surface-sunken'] : c.surface,
        borderColor: c['line-strong'],
        borderRadius: radius.md,
        borderWidth: 1,
        flexDirection: 'row',
        gap: space[3],
        minHeight: control.md,
        paddingHorizontal: space[3],
        paddingVertical: space[2],
      })}
    >
      <View style={{ flex: 1 }}>
        <T v="body-sm">{title}</T>
        {subtitle ? (
          <T color="ink-muted" v="caption">
            {subtitle}
          </T>
        ) : null}
      </View>
      <Icon color="ink-muted" name="chevronDown" size={18} />
    </Pressable>
  )
}

function Row({ title, subtitle, selected, onPress }: { title: string; subtitle: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: selected ? c['brand-soft'] : pressed ? c['surface-sunken'] : c.surface,
        borderColor: selected ? c.brand : c['line-strong'],
        borderRadius: radius.md,
        borderWidth: 1,
        flexDirection: 'row',
        gap: space[3],
        minHeight: control.md,
        paddingHorizontal: space[3],
        paddingVertical: space[2],
      })}
    >
      <View style={{ flex: 1 }}>
        <T color={selected ? 'brand-ink' : 'ink'} v="body-sm">
          {title}
        </T>
        <T color="ink-muted" v="caption">
          {subtitle}
        </T>
      </View>
      {selected ? <Icon color="brand-ink" name="check" size={16} /> : null}
    </Pressable>
  )
}
