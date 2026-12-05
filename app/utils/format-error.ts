// Turns what the wallet and the Solana RPC throw into a sentence a person can act on.
// Errors written by this app pass through unchanged. No React Native imports.

const KNOWN: [RegExp, string][] = [
  [/sign request declined/i, 'You declined the request in your wallet. Nothing was sent.'],
  [
    /authorization request failed/i,
    'Your wallet didn’t authorize the request. Try again, and approve it in the wallet.',
  ],
  [
    /no installed wallet|ERROR_WALLET_NOT_FOUND/i,
    'No compatible wallet was found on this phone. Install a Solana wallet, or Fake Wallet, then try again.',
  ],
  [/CancellationException|association.*(cancel|timed? ?out)/i, 'The wallet closed before finishing. Try again.'],
  [
    /payloads invalid for signing|not ?submitted/i,
    'The wallet couldn’t send the transaction. If it stayed open for a minute or more, the transaction expired: try again.',
  ],
  [/\b429\b|too many requests/i, 'Devnet is busy right now. Wait a few seconds and try again.'],
  [
    /network request failed|failed to fetch|fetch failed|\b50[234]\b.*(gateway|unavailable)/i,
    'Couldn’t reach Solana devnet. Check your connection and try again.',
  ],
  [/blockhash not found|block height exceeded/i, 'The transaction took too long and expired. Try again.'],
]

export function formatError(error: unknown): string {
  const raw = rawMessage(error)
  return KNOWN.find(([pattern]) => pattern.test(raw))?.[1] ?? raw
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  if (typeof error === 'string' && error.trim().length > 0) return error
  return 'Something went wrong. Try again.'
}
