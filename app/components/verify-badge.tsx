import { View } from 'react-native'
import { AddressChip } from '@/components/ds/address-chip'
import { Attribution } from '@/components/ds/attribution'
import { Loading, Problem } from '@/components/ds/card'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { Tone, toneColors } from '@/components/ds/tone'
import { radius, space, useTheme } from '@/theme'
import { VerifyResult } from '@/utils/api'

const looks: Record<VerifyResult['status'], { tone: Tone; icon: IconName; title: (s: string) => string; sub: string }> =
  {
    VERIFIED: {
      tone: 'brand',
      icon: 'shieldCheck',
      title: (s) => `Verified ${s}`,
      sub: 'CoinGecko lists this as the real coin. Check the naira rate next.',
    },
    IMPOSTER: {
      tone: 'alarm',
      icon: 'alert',
      title: (s) => `This isn’t the real ${s}`,
      sub: 'Don’t accept it. Ask for the real one.',
    },
    UNLISTED: {
      tone: 'caution',
      icon: 'help',
      title: () => 'Not listed on CoinGecko',
      sub: 'We can’t verify this coin. Only trade it if you know it well.',
    },
  }

/** The real-coin check result, with its CoinGecko attribution. */
export function VerifyBadge({
  query,
}: {
  query: { data: VerifyResult | undefined; isPending: boolean; error: Error | null; refetch?: () => unknown }
}) {
  const { c } = useTheme()
  const data = query.data
  if (!data) {
    if (query.isPending) return <Loading label="Checking if this coin is real…" />
    return (
      <Problem
        error={query.error}
        message="Couldn’t verify this coin. Retry before you trade."
        onRetry={query.refetch ? () => void query.refetch!() : undefined}
      />
    )
  }
  const look = looks[data.status]
  const colors = toneColors(look.tone)
  const symbol = data.tokenSymbol ?? data.symbol?.toUpperCase() ?? 'token'
  return (
    <View style={{ gap: space[1] }}>
      <View
        accessibilityLiveRegion="polite"
        style={{
          backgroundColor: c[colors.soft],
          borderRadius: radius.lg,
          flexDirection: 'row',
          gap: space[3],
          padding: space[4],
        }}
      >
        <View
          style={{
            alignItems: 'center',
            backgroundColor: c.surface,
            borderRadius: radius.pill,
            height: 36,
            justifyContent: 'center',
            width: 36,
          }}
        >
          <Icon color={colors.ink} name={look.icon} size={20} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T color={colors.ink} v="headline">
            {look.title(symbol)}
          </T>
          <T color={colors.ink} v="body-sm">
            {look.sub}
          </T>
          {data.status === 'IMPOSTER' && data.officialMint ? (
            <View style={{ marginTop: space[1] }}>
              <AddressChip address={data.officialMint} label="Real coin address" />
            </View>
          ) : null}
        </View>
      </View>
      <Attribution />
    </View>
  )
}
