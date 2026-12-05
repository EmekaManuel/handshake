import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useRef } from 'react'
import { Modal, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/ds/button'
import { T } from '@/components/ds/text'
import { radius, space, useTheme } from '@/theme'

/** Full-screen camera that hands back the first QR code it reads. */
export function QrScanner({
  visible,
  title,
  onScanned,
  onClose,
}: {
  visible: boolean
  title: string
  onScanned: (data: string) => void
  onClose: () => void
}) {
  const { c } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const done = useRef(false)

  useEffect(() => {
    if (!visible) return
    done.current = false
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission()
  }, [visible, permission, requestPermission])

  return (
    <Modal animationType="slide" onRequestClose={onClose} visible={visible}>
      <SafeAreaView style={{ backgroundColor: c.bg, flex: 1, gap: space[3], padding: space[4] }}>
        <T center v="headline">
          {title}
        </T>
        <View style={{ borderRadius: radius.lg, flex: 1, justifyContent: 'center', overflow: 'hidden' }}>
          {permission?.granted ? (
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (done.current) return // the camera reports the same code many times a second
                done.current = true
                onScanned(data)
              }}
              style={{ flex: 1 }}
            />
          ) : (
            <T center color="ink-muted">
              Allow the camera to scan. You can also paste the address instead.
            </T>
          )}
        </View>
        <Button onPress={onClose} title="Close camera" variant="secondary" />
      </SafeAreaView>
    </Modal>
  )
}
