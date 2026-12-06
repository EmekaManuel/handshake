interface Env {
  WATCH_API_URL: string
  WATCH_CRON_SECRET: string
}

async function tick(env: Env) {
  const response = await fetch(new URL('/api/watch/tick', env.WATCH_API_URL), {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WATCH_CRON_SECRET}` },
  })
  if (!response.ok) throw new Error(`Handshake watch endpoint returned HTTP ${response.status}`)
  console.log('Watch tick', await response.json())
}

export default {
  scheduled(_event: unknown, env: Env, context: { waitUntil: (promise: Promise<void>) => void }) {
    context.waitUntil(tick(env))
  },
}
