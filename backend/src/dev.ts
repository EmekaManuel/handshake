import { serve } from '@hono/node-server'
import app from './index.js'

const port = Number(process.env.PORT ?? 8787)
const hostname = process.env.HOST ?? '127.0.0.1'
serve({ fetch: app.fetch, hostname, port }, (info) => {
  console.log(`Handshake backend listening on http://${hostname}:${info.port}`)
})
