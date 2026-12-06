import type { AlarmType } from './api'

export const alarmCopy: Record<AlarmType, { title: string; message: string }> = {
  PRICE_MOVE: {
    title: 'Price changed',
    message: 'The price changed since you agreed. Check the new price before paying or sending coins.',
  },
  LIQUIDITY_PULLED: {
    title: 'Harder to sell',
    message: 'Buyers pulled money out. Check the deal before you pay or send coins.',
  },
  WHALE_SELLING: {
    title: 'Big holder selling',
    message: 'A big holder may be selling. Check the deal before you pay or send coins.',
  },
  AUTHORITY_CHANGED: {
    title: 'Coin rules changed',
    message: 'The coin rules changed. Check if the creator can print or freeze coins.',
  },
}

export function alarmMessage(type: AlarmType, original: string): string {
  const percent = original.match(/\b\d+(?:\.\d+)?%/)?.[0]
  let message = alarmCopy[type].message
  if (type === 'PRICE_MOVE' && percent) {
    const direction = original.match(/% (above|below)\b/i)?.[1]
    if (direction)
      message = `The price is ${percent} ${direction} what you agreed. Check it before paying or sending coins.`
  }
  if (type === 'LIQUIDITY_PULLED' && percent) {
    message = `Trading funds dropped ${percent}. Check the deal before you pay or send coins.`
  }
  return original.startsWith('Test alarm') ? `Test alarm. ${message}` : message
}

export function widgetAlarmTitle(type: string): string {
  return Object.hasOwn(alarmCopy, type) ? alarmCopy[type as AlarmType].title : 'Check your trade'
}

// The API also serves older clients. Translate the established reason strings at display time.
const riskReasons: [RegExp, (match: RegExpMatchArray) => string][] = [
  [/creator can still mint/i, () => 'The creator can still print more of this coin. Keep the amount small.'],
  [/creator can freeze/i, () => 'The creator can freeze your coins. Choose a different coin.'],
  [/top 10 holders own (\d+%)/i, ([, share]) => `A few wallets own ${share} of this coin. Keep the amount small.`],
  [/sees no trading pool/i, () => 'We can’t find a place to sell this coin. Choose another coin.'],
  [/of liquidity/i, () => 'This coin may be hard to sell. Try a smaller amount.'],
  [/pool is only/i, () => 'People only recently started trading this coin. Keep the amount small.'],
  [/of trades .* were sells/i, () => 'Most recent trades were sales. Check the price again before you agree.'],
]

export function riskReason(raw: string): string {
  for (const [pattern, explain] of riskReasons) {
    const match = raw.match(pattern)
    if (match) return explain(match)
  }
  return 'This check found a risk. Check the price again or choose another coin.'
}
