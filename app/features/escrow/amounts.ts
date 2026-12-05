/** "12.5" -> 12500000n for 6 decimals. Null if it isn't a positive amount the token can represent. */
export function toBaseUnits(text: string, decimals: number): bigint | null {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text.trim())
  if (!match) return null
  const [, whole = '', fraction = ''] = match
  if ((!whole && !fraction) || fraction.length > decimals) return null
  const units = BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0')
  return units > 0n && units < 2n ** 64n ? units : null
}

export const fromBaseUnits = (units: bigint, decimals: number): number => Number(units) / 10 ** decimals
