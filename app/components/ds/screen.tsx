import { PropsWithChildren, ReactElement, ReactNode } from 'react'
import { KeyboardAvoidingView, RefreshControlProps, ScrollView, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppBar } from '@/components/ds/app-bar'
import { space, useTheme } from '@/theme'

/** App bar, a stack of content, and the bottom action bar that holds the screen's one primary button. */
export function Screen({
  title,
  right,
  actions,
  overlay,
  refreshControl,
  children,
}: PropsWithChildren<{
  title?: string
  right?: ReactNode
  actions?: ReactNode
  /** Floats over the content, just above the bottom bar. */
  overlay?: ReactNode
  refreshControl?: ReactElement<RefreshControlProps>
}>) {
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
          refreshControl={refreshControl}
          style={{ flex: 1 }}
        >
          {children}
        </ScrollView>
        {overlay ? (
          <View pointerEvents="box-none" style={{ height: 0, zIndex: 1 }}>
            <View style={{ bottom: space[4], left: space[4], position: 'absolute', right: space[4] }}>{overlay}</View>
          </View>
        ) : null}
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
