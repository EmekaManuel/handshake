import { PropsWithChildren } from 'react'
import { Modal, Pressable, ScrollView, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon } from '@/components/ds/icon'
import { T } from '@/components/ds/text'
import { control, radius, space, useTheme } from '@/theme'

/** A panel that rises from the bottom, over a dimmed screen. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  return (
    <Modal
      animationType="slide"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <SafeAreaProvider>
        <Panel onClose={onClose} title={title}>
          {children}
        </Panel>
      </SafeAreaProvider>
    </Modal>
  )
}

function Panel({ title, onClose, children }: PropsWithChildren<{ title: string; onClose: () => void }>) {
  const { c, shadow } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable
        accessibilityLabel="Close"
        onPress={onClose}
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)', bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }}
      />
      <View
        style={{
          backgroundColor: c.bg,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          boxShadow: shadow.sheet,
          maxHeight: '85%',
        }}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', paddingHorizontal: space[4], paddingTop: space[2] }}>
          <T accessibilityRole="header" style={{ flex: 1 }} v="headline">
            {title}
          </T>
          <Pressable
            accessibilityLabel="Close"
            accessibilityRole="button"
            onPress={onClose}
            style={{ alignItems: 'center', height: control.md, justifyContent: 'center', width: control.md }}
          >
            <Icon name="x" />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={{ gap: space[3], padding: space[4], paddingBottom: space[4] + insets.bottom }}
        >
          {children}
        </ScrollView>
      </View>
    </View>
  )
}
