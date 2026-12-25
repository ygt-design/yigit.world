import { Readable } from 'node:stream'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { GET as arena } from './api/arena.js'

// Vite doesn't run Vercel functions, so serve api/arena.js from the dev and
// preview servers too. Restart after editing .env.
function arenaApi() {
  const mount = (server) => {
    server.middlewares.use('/api/arena', async (req, res) => {
      const response = await arena(
        new Request(new URL(req.originalUrl, 'http://localhost')),
      )
      res.writeHead(response.status, Object.fromEntries(response.headers))
      Readable.fromWeb(response.body).pipe(res)
    })
  }
  return { name: 'arena-api', configureServer: mount, configurePreviewServer: mount }
}

// https://vite.dev/config/
// basic-ssl serves dev over HTTPS (self-signed cert) — required for iOS to
// show the DeviceOrientation permission prompt when testing on a phone.
export default defineConfig(({ mode }) => {
  // The function reads process.env, as it does on Vercel. No VITE_ prefix on
  // the key: Vite only exposes VITE_ variables to the browser bundle.
  const { ARENA_API_KEY, VITE_GROUP_SLUG } = loadEnv(mode, process.cwd(), '')
  if (ARENA_API_KEY) process.env.ARENA_API_KEY = ARENA_API_KEY
  if (VITE_GROUP_SLUG) process.env.VITE_GROUP_SLUG = VITE_GROUP_SLUG

  return { plugins: [react(), basicSsl(), arenaApi()] }
})
