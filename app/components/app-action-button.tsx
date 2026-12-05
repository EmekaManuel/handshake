import { useState } from 'react'
import { View } from 'react-native'
import { AppStatus, AppStatusProps } from '@/components/app-status'
import { Button, ButtonVariant } from '@/components/ds/button'
import { space } from '@/theme'
import { formatError } from '@/utils/format-error'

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

  async function submit() {
    if (isLoading) {
      return
    }
    setIsLoading(true)
    setStatus(null)
    try {
      setStatus((await onPress()) ?? null)
    } catch (error) {
      setStatus({ description: formatError(error), status: 'danger', title: `${title} failed` })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <View style={{ gap: space[2] }}>
      {status ? <AppStatus {...status} /> : null}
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
