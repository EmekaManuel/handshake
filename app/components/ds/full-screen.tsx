import { PropsWithChildren, ReactNode } from 'react'
import { Modal, ScrollView, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { T } from '@/components/ds/text'
import { space, useTheme } from '@/theme'

/** A task that takes over the screen: its title, a stack of content, and the actions at the bottom. */
export function FullScreen({
  visible,
  title,
  actions,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; title: string; actions: ReactNode; onClose: () => void }>) {
  const { c } = useTheme()
  return (
    <Modal
      animationType="slide"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      visible={visible}
    >
      <SafeAreaProvider>
        <SafeAreaView style={{ backgroundColor: c.bg, flex: 1 }}>
          <View style={{ height: 56, justifyContent: 'center', paddingHorizontal: space[4] }}>
            <T accessibilityRole="header" v="headline">
              {title}
            </T>
          </View>
          <ScrollView contentContainerStyle={{ gap: space[3], padding: space[4], paddingTop: space[1] }}>
            {children}
          </ScrollView>
          <View
            style={{
              backgroundColor: c.surface,
              borderTopColor: c.line,
              borderTopWidth: 1,
              gap: space[2],
              paddingHorizontal: space[4],
              paddingVertical: space[3],
            }}
          >
            {actions}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  )
}
