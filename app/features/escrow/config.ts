import idl from '@/idl/handshake_escrow.json'

// Public values only: the program and the devnet test token.
export const PROGRAM_ID = process.env.EXPO_PUBLIC_PROGRAM_ID || idl.address
export const TEST_MINT = process.env.EXPO_PUBLIC_TEST_MINT || 'HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX'
export const TEST_TOKEN_SYMBOL = 'practice USDT'
export const TEST_TOKEN_DECIMALS = 6
export const MIN_EXPIRY_SECS = 300
export const MAX_EXPIRY_SECS = 86_400
