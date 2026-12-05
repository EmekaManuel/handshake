import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useRef } from 'react'
import { Modal, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PrimaryButton } from '@/components/ui'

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
  const [permission, requestPermission] = useCameraPermissions()
  const done = useRef(false)

  useEffect(() => {
    if (!visible) return
    done.current = false
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission()
  }, [visible, permission, requestPermission])

  return (
    <Modal animationType="slide" onRequestClose={onClose} visible={visible}>
      <SafeAreaView style={{ backgroundColor: '#000', flex: 1, gap: 12, padding: 12 }}>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
        <View style={{ flex: 1, justifyContent: 'center', overflow: 'hidden' }}>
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
            <Text style={{ color: '#fff', textAlign: 'center' }}>
              Camera permission is needed to scan. You can also paste the value instead.
            </Text>
          )}
        </View>
        <PrimaryButton onPress={onClose} title="Close" />
      </SafeAreaView>
    </Modal>
  )
}
