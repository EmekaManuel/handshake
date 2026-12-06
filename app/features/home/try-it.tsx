import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { Icon, IconName } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { Tone, toneColors } from '@/components/ds/tone'
import { radius, space, useTheme } from '@/theme'

/** The two ways to see the app work without a second person or any risk. */
export function TryIt() {
  const { c } = useTheme()
  const router = useRouter()
  return (
    <View style={{ gap: space[3], marginTop: space[3] }}>
      <T accessibilityRole="header" v="title">
        Try it with practice money
      </T>
      <View
        style={{
          backgroundColor: c.surface,
          borderColor: c.line,
          borderRadius: radius.lg,
          borderWidth: 1,
          overflow: 'hidden',
        }}
      >
        <Row
          icon="users"
          line="Finish a trade with a practice seller"
          onPress={() => router.push('/practice')}
          title="Practice trade"
          tone="brand"
        />
        <View style={{ backgroundColor: c.line, height: 1 }} />
        <Row
          icon="bell"
          line="See how an alarm warns you when a coin drops"
          onPress={() => router.push('/replay')}
          title="Replay a coin crash"
          tone="neutral"
        />
      </View>
    </View>
  )
}

function Row({
  icon,
  tone,
  title,
  line,
  onPress,
}: {
  icon: IconName
  tone: Tone
  title: string
  line: string
  onPress: () => void
}) {
  const { c } = useTheme()
  const look = toneColors(tone)
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? c['surface-sunken'] : 'transparent',
        flexDirection: 'row',
        gap: space[3],
        minHeight: 64,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      })}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: c[look.soft],
          borderRadius: radius.md,
          height: 40,
          justifyContent: 'center',
          width: 40,
        }}
      >
        <Icon color={look.ink} name={icon} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline">{title}</T>
        <T color="ink-muted" v="body-sm">
          {line}
        </T>
      </View>
      <Icon color="ink-muted" name="arrowRight" size={18} />
    </Pressable>
  )
}
