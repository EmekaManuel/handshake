import { useRouter } from 'expo-router'
import { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ds/icon'
import { Logo } from '@/components/ds/logo'
import { T } from '@/components/ds/text'
import { control, radius, space, useTheme } from '@/theme'

/** 56px. Home shows the logo; every other screen a back button and its title. */
export function AppBar({ title, right }: { title?: string; right?: ReactNode }) {
  const { c } = useTheme()
  const router = useRouter()
  return (
    <View
      style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], height: 56, paddingHorizontal: space[4] }}
    >
      {title ? (
        <>
          <Pressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            // A deep link can open a screen with nothing behind it.
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: pressed ? c['surface-sunken'] : 'transparent',
              borderRadius: radius.pill,
              height: control.md,
              justifyContent: 'center',
              marginLeft: -10,
              width: control.md,
            })}
          >
            <Icon name="arrowLeft" size={22} />
          </Pressable>
          <T accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }} v="headline">
            {title}
          </T>
        </>
      ) : (
        <View style={{ flex: 1 }}>
          <Logo />
        </View>
      )}
      {right}
    </View>
  )
}
