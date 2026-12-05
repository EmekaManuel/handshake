export const grouped = (n: number, digits = 0): string => {
  const [whole, fraction] = n.toFixed(digits).split('.')
  const withCommas = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return fraction ? `${withCommas}.${fraction}` : withCommas
}

export const naira = (n: number, digits = 0): string => `₦${grouped(n, digits)}`

/** Up to 6 decimals, without trailing zeros: 5, 12.5, 0.000001 */
export const tokens = (n: number): string => grouped(n, 6).replace(/\.?0+$/, '')

export const short = (address: string): string => `${address.slice(0, 4)}…${address.slice(-4)}`

/** 3725 -> "1:02:05", 65 -> "1:05" */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
  const two = (v: number) => String(v).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}
