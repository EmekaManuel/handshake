export const grouped = (n: number, digits = 0): string => {
  const [whole, fraction] = n.toFixed(digits).split('.')
  const withCommas = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return fraction ? `${withCommas}.${fraction}` : withCommas
}

export const naira = (n: number, digits = 0): string => `₦${grouped(n, digits)}`

/** A naira price per token: two decimals, or four significant figures for tokens worth less than a naira. */
export const nairaRate = (n: number): string =>
  n >= 1 || n <= 0 ? naira(n, 2) : `₦${n.toFixed(3 - Math.floor(Math.log10(n)))}`

/** A naira total: whole naira once it is large enough for that to be honest. */
export const nairaTotal = (n: number): string => (n >= 1000 ? naira(n) : nairaRate(n))

export const signedUsd = (n: number): string => `${n < 0 ? '−' : '+'}$${grouped(Math.abs(n))}`

export const timeOfDay = (iso: string): string => new Date(iso).toTimeString().slice(0, 8)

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
