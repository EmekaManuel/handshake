import { useEffect } from 'react'

import { saveWidgetTrade, loadWidgetTrade } from './widget-data'
import { refreshWidgets } from './widget-task-handler'

/**
 * Points the home-screen widget at this trade while it is locked, and away from it once it ends.
 * A failed widget update never matters to the trade, so errors are dropped.
 */
export function useFollowTrade(trade: string, locked: boolean, closed: boolean) {
  useEffect(() => {
    void (async () => {
      const current = await loadWidgetTrade()
      if (locked && current !== trade) await saveWidgetTrade(trade)
      else if (closed && current === trade) await saveWidgetTrade(null)
      else return
      await refreshWidgets()
    })().catch(() => {})
  }, [trade, locked, closed])
}
