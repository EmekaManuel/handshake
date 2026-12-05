import type { ColorName } from '@/theme'

export type Tone = 'neutral' | 'brand' | 'alarm' | 'caution'

/** The soft ground and the text colour that goes on it. A tone is never shown without a word. */
export const toneColors = (tone: Tone): { soft: ColorName; ink: ColorName } =>
  tone === 'neutral' ? { soft: 'surface-sunken', ink: 'ink-muted' } : { soft: `${tone}-soft`, ink: `${tone}-ink` }
