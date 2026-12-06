'use no memo'

import { Appearance } from 'react-native'
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget'

import { HandshakeWidget, type WidgetData } from '@/widgets/HandshakeWidget'

import { fetchWidgetData, toWidgetData } from './widget-data'

/** Names must match the widgets in app.json. */
export const WIDGET_NAMES = ['HandshakeSmall', 'HandshakeMedium'] as const

const offline: WidgetData = {
  rate: 0, low7d: 0, high7d: 0, change24h: 0, updatedAgo: 'offline', status: 'none', attribution: 'Data provided by CoinGecko',
}

async function draw(width: number) {
  const api = await fetchWidgetData()
  const data = api ? toWidgetData(api) : offline
  // Both themes are handed over, so Android picks the one that matches the system at draw time.
  return {
    light: <HandshakeWidget data={data} theme="light" width={width} />,
    dark: <HandshakeWidget data={data} theme="dark" width={width} />,
  }
}

/** Runs headless, also while the app is closed, for adds, resizes and the 30-minute refresh. */
export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (!(WIDGET_NAMES as readonly string[]).includes(widgetInfo.widgetName) || widgetAction === 'WIDGET_DELETED') return
  renderWidget(await draw(widgetInfo.width))
}

/** Redraws every widget on the home screen now, after the followed trade changes. */
export async function refreshWidgets() {
  for (const widgetName of WIDGET_NAMES) {
    await requestWidgetUpdate({ widgetName, renderWidget: async (info) => draw(info.width) })
  }
}
