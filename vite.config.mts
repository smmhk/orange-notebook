import { Readable } from 'node:stream'
import { defineConfig, loadEnv } from 'vite'
import { handleApi } from './server/api.ts'
import { handleDevelopmentCoaching } from './server/dev-coaching.ts'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
    plugins: [{
      name: 'orange-notebook-api',
      configureServer(server) {
        server.middlewares.use(async (incoming, outgoing, next) => {
          if (!incoming.url?.startsWith('/api/')) return next()
          try {
            const method = incoming.method ?? 'GET'
            const request = new Request('http://localhost' + incoming.url, {
              method,
              headers: Object.entries(incoming.headers).flatMap(([name, value]) =>
                value === undefined ? [] : [[name, Array.isArray(value) ? value.join(', ') : value]]),
              ...(method === 'GET' || method === 'HEAD' ? {} : {
                body: Readable.toWeb(incoming),
                duplex: 'half',
              }),
            } as RequestInit)
            const development = incoming.url.startsWith('/api/dev-v2/')
            const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(incoming.socket.remoteAddress ?? '')
            const origin = incoming.headers.origin
            const sameOrigin = !origin || origin === 'http://' + incoming.headers.host || origin === 'https://' + incoming.headers.host
            const response = development
              ? loopback && sameOrigin ? await handleDevelopmentCoaching(request, env) : new Response(null, { status: 403 })
              : await handleApi(request, env)
            outgoing.writeHead(response.status, Object.fromEntries(response.headers))
            outgoing.end(Buffer.from(await response.arrayBuffer()))
          } catch {
            outgoing.writeHead(500, { 'Content-Type': 'application/json' })
            outgoing.end(JSON.stringify({ error: 'The local server could not process the request. Try again.' }))
          }
        })
      },
    }],
  }
})
