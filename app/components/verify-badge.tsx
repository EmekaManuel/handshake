import { Text, View } from 'react-native'
import { ErrorBox, Loading, colors } from '@/components/ui'
import { VerifyResult } from '@/utils/api'

const looks = {
  VERIFIED: { color: colors.green, bg: '#e6f4ea', label: 'Verified', icon: '✓' },
  IMPOSTER: { color: colors.red, bg: '#fce8e6', label: 'Imposter', icon: '✕' },
  UNLISTED: { color: colors.amber, bg: '#fef7e0', label: 'Unlisted', icon: '!' },
}

/** The real-coin check result. Always shown next to a "Data from CoinGecko" attribution. */
export function VerifyBadge({
  query,
}: {
  query: { data: VerifyResult | undefined; isPending: boolean; error: Error | null }
}) {
  if (query.data) {
    const look = looks[query.data.status]
    return (
      <View
        style={{
          backgroundColor: look.bg,
          borderColor: look.color,
          borderRadius: 6,
          borderWidth: 1,
          gap: 4,
          padding: 12,
        }}
      >
        <Text style={{ color: look.color, fontSize: 18, fontWeight: '700' }}>
          {look.icon} {look.label}
        </Text>
        <Text style={{ color: look.color }}>{query.data.message}</Text>
      </View>
    )
  }
  if (query.isPending) return <Loading label="Checking this is the real coin…" />
  return <ErrorBox message={`Couldn’t run the real-coin check. ${query.error?.message ?? ''}`} />
}
