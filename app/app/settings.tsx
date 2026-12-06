import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { Screen } from '@/components/ds/screen'
import { Guide } from '@/features/home/first-run-guide'

export default function Settings() {
  const [showGuide, setShowGuide] = useState(false)
  return (
    <Screen title="Settings">
      <Button icon="help" onPress={() => setShowGuide(true)} title="How Handshake works" variant="secondary" />
      {showGuide ? <Guide onClose={() => setShowGuide(false)} /> : null}
    </Screen>
  )
}
