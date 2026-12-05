import { PropsWithChildren, ReactNode } from 'react'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppBar } from '@/components/ds/app-bar'
import { space, useTheme } from '@/theme'

/** App bar, a stack of content, and the bottom action bar that holds the screen's one primary button. */
export function Screen({
  title,
  right,
  actions,
  children,
}: PropsWithChildren<{ title?: string; right?: ReactNode; actions?: ReactNode }>) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: c.bg, flex: 1 }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <AppBar right={right} title={title} />
        <ScrollView
          contentContainerStyle={{
            gap: space[3],
            padding: space[4],
            paddingTop: space[1],
            paddingBottom: space[4] + (actions ? 0 : insets.bottom),
          }}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
        >
          {children}
        </ScrollView>
        {actions ? (
          <View
            style={{
              backgroundColor: c.surface,
              borderTopColor: c.line,
              borderTopWidth: 1,
              gap: space[2],
              paddingBottom: space[3] + insets.bottom,
              paddingHorizontal: space[4],
              paddingTop: space[3],
            }}
          >
            {actions}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
