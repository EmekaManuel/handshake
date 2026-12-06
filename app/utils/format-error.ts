// A short explanation for the screen. The original error stays in Details.
const KNOWN: [RegExp, string][] = [
  [/sign request declined/i, 'You declined in your wallet. Retry and approve the request.'],
  [/authorization request failed/i, 'Your wallet didn’t approve the request. Retry and approve it.'],
  [/no installed wallet|ERROR_WALLET_NOT_FOUND/i, 'Install a Solana wallet or Fake Wallet, then retry.'],
  [
    /CancellationException|association.*(cancel|timed? ?out)/i,
    'Your wallet closed early. Retry and finish in your wallet.',
  ],
  [/sent, but devnet has not confirmed/i, 'You sent the request. Check the trade before trying again.'],
  [
    /payloads invalid for signing|not ?submitted|blockhash not found|block height exceeded/i,
    'The wallet request expired or didn’t go through. Check the trade, then retry.',
  ],
  [/\b429\b|too many requests/i, 'The service is busy. Wait a few seconds and retry.'],
  [
    /try again tomorrow|once per (day|24 hours)|already (claimed|got test funds today)|daily limit/i,
    'You’ve reached today’s limit. Come back tomorrow.',
  ],
  [
    /network request failed|failed to fetch|fetch failed|could not reach|\b50[234]\b.*(gateway|unavailable)/i,
    'Couldn’t connect. Check your connection and retry.',
  ],
  [/took too long to answer/i, 'We didn’t get an answer in time. Check your connection and retry.'],
  [/couldn’t be read|server returned an error/i, 'The service didn’t respond as expected. Wait a moment and retry.'],
  [/no practice USDT yet|not enough practice USDT/i, 'You’re short of practice money. Get some on Home.'],
  [/not enough devnet SOL|insufficient lamports/i, 'You’re short of SOL. Get practice money on Home.'],
  [/already closed|accountnotinitialized.*trade/i, 'The trade is closed. Go back and check its status.'],
  [/connect a wallet first/i, 'Connect your wallet and retry.'],
  [
    /returned no (signature|signed code)|returned a signature that does not verify/i,
    'Your wallet didn’t confirm the code. Retry and approve it.',
  ],
  [/not visible on devnet yet/i, 'The trade details are still loading. Wait a moment and retry.'],
]

export function errorDetails(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return typeof error === 'string' ? error : ''
}

export function formatError(error: unknown, fallback = 'Something went wrong. Retry in a moment.'): string {
  const raw = errorDetails(error)
  return KNOWN.find(([pattern]) => pattern.test(raw))?.[1] ?? fallback
}
