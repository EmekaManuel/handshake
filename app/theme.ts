// The design tokens from design/tokens.json, under the same names, for the light and dark themes.
import { TextStyle, useColorScheme } from 'react-native'

const light = {
  bg: '#f7f6f3',
  surface: '#ffffff',
  'surface-sunken': '#efeeea',
  line: '#e4e2dc',
  'line-strong': '#8c887e',
  ink: '#141412',
  'ink-muted': '#5e5b54',
  brand: '#0b6e4f',
  'brand-hover': '#095c42',
  'on-brand': '#ffffff',
  'brand-soft': '#e3f1ea',
  'brand-ink': '#0a5a41',
  alarm: '#f06a1d',
  'on-alarm': '#1a0a03',
  'alarm-soft': '#fdebe1',
  'alarm-ink': '#a3360a',
  caution: '#a87300',
  'caution-soft': '#fbf1dc',
  'caution-ink': '#7a4a00',
  focus: '#1f6feb',
  'focus-soft': 'rgba(31, 111, 235, 0.18)',
  'qr-paper': '#ffffff',
  'qr-ink': '#141412',
}

export type Colors = typeof light
export type ColorName = keyof Colors

const dark: Colors = {
  bg: '#0e0f0d',
  surface: '#17181a',
  'surface-sunken': '#0a0b0a',
  line: '#2a2c2e',
  'line-strong': '#6b6f74',
  ink: '#f2f1ee',
  'ink-muted': '#a4a29c',
  brand: '#4be39a',
  'brand-hover': '#6feaae',
  'on-brand': '#04140d',
  'brand-soft': '#10291e',
  'brand-ink': '#6ee7a8',
  alarm: '#f2602a',
  'on-alarm': '#1a0a03',
  'alarm-soft': '#2e1408',
  'alarm-ink': '#ff9d72',
  caution: '#e8a317',
  'caution-soft': '#2a1f08',
  'caution-ink': '#f5c04d',
  focus: '#6ea8ff',
  'focus-soft': 'rgba(110, 168, 255, 0.25)',
  'qr-paper': '#ffffff',
  'qr-ink': '#141412',
}

const shadows = {
  light: {
    card: '0px 1px 2px rgba(20, 20, 18, 0.06), 0px 1px 1px rgba(20, 20, 18, 0.04)',
    sheet: '0px 12px 32px rgba(20, 20, 18, 0.14)',
  },
  dark: {
    card: '0px 0px 0px 1px rgba(255, 255, 255, 0.02)',
    sheet: '0px 12px 32px rgba(0, 0, 0, 0.6)',
  },
}

/** space-1 … space-12 */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 } as const

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const

export const control = { lg: 52, md: 44 } as const

// One file per weight: Android picks the face by family name, not by fontWeight. The design's 550 and
// 650 weights round to the nearest bundled face.
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: 'JetBrainsMono_500Medium',
} as const

const text = (fontFamily: string, fontSize: number, lineHeight: number, letterSpacingEm = 0): TextStyle => ({
  fontFamily,
  fontSize,
  lineHeight,
  letterSpacing: letterSpacingEm * fontSize,
})

export const type = {
  display: text(fonts.bold, 40, 44, -0.02),
  'title-lg': text(fonts.bold, 28, 34, -0.015),
  title: text(fonts.semibold, 22, 28, -0.01),
  headline: text(fonts.semibold, 17, 24),
  body: text(fonts.regular, 16, 24),
  'body-sm': text(fonts.regular, 14, 20),
  label: text(fonts.medium, 13, 16, 0.01),
  caption: text(fonts.medium, 12, 16),
  mono: text(fonts.mono, 13, 20),
}

export type TypeName = keyof typeof type

export function useTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  return { scheme, c: scheme === 'dark' ? dark : light, shadow: shadows[scheme] } as const
}

export const palette = { light, dark }
