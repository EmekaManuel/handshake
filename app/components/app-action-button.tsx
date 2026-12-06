import { useState } from 'react'
import { View } from 'react-native'
import { AppStatus, AppStatusProps } from '@/components/app-status'
import { Button, ButtonVariant } from '@/components/ds/button'
import { Problem } from '@/components/ds/card'
import { space } from '@/theme'

/**
 * A Button that runs an async action, keeps it from floating as an unhandled
 * rejection, disables itself while in flight, and shows the outcome inline.
 */
export function AppActionButton({
  disabled,
  onPress,
  title,
  variant = 'secondary',
  size = 'md',
}: {
  disabled?: boolean
  onPress: () => Promise<AppStatusProps | void>
  title: string
  variant?: ButtonVariant
  size?: 'lg' | 'md'
}) {
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState<AppStatusProps | null>(null)
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  async function submit() {
    if (isLoading) {
      return
    }
    setIsLoading(true)
    setStatus(null)
    setFailure(null)
    try {
      setStatus((await onPress()) ?? null)
    } catch (error) {
      setFailure({ error })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <View style={{ gap: space[2] }}>
      {status ? <AppStatus {...status} /> : null}
      {failure ? <Problem error={failure.error} onRetry={disabled ? undefined : () => void submit()} /> : null}
      <Button
        disabled={disabled}
        loading={isLoading}
        onPress={() => void submit()}
        size={size}
        title={title}
        variant={variant}
      />
    </View>
  )
}
