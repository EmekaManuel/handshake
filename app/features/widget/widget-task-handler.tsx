'use no memo'

import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget'

import { fetchWidgetData } from './widget-data'
import { HandshakeWidget } from './widget-view'

/** Names must match the widgets in app.json. */
export const WIDGET_SIZES = { HandshakeSmall: 'small', HandshakeMedium: 'medium' } as const

/** Runs headless, also while the app is closed, for adds, resizes and the 30-minute refresh. */
export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  const size = WIDGET_SIZES[widgetInfo.widgetName as keyof typeof WIDGET_SIZES]
  if (!size || widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return
  const data = await fetchWidgetData()
  renderWidget({
    light: <HandshakeWidget data={data} scheme="light" size={size} />,
    dark: <HandshakeWidget data={data} scheme="dark" size={size} />,
  })
}

/** Redraws every widget on the home screen now, after the followed trade changes. */
export async function refreshWidgets() {
  for (const widgetName of Object.keys(WIDGET_SIZES) as (keyof typeof WIDGET_SIZES)[]) {
    await requestWidgetUpdate({
      widgetName,
      renderWidget: async () => {
        const data = await fetchWidgetData()
        const size = WIDGET_SIZES[widgetName]
        return {
          light: <HandshakeWidget data={data} scheme="light" size={size} />,
          dark: <HandshakeWidget data={data} scheme="dark" size={size} />,
        }
      },
    })
  }
}
