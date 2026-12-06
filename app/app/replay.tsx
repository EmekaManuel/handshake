import { Screen } from '@/components/ds/screen'
import { ReplayPlayer } from '@/features/replay/replay-player'

export default function Replay() {
  return (
    <Screen title="Coin crash replay">
      <ReplayPlayer />
    </Screen>
  )
}
