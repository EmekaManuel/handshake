import { Note } from '@/components/ds/card'

export type AppStatusProps = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function AppStatus({ description, status, title }: AppStatusProps) {
  return (
    <Note icon={status === 'danger' ? 'alert' : 'check'} tone={status === 'danger' ? 'alarm' : 'brand'}>
      {title}: {description}
    </Note>
  )
}
