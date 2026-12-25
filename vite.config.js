import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { GET as arena } from './api/arena.js'
import { GET as llms } from './api/llms.js'
import { GET as sitemap } from './api/sitemap.js'
import { finishHtml, llmsFile, vercelFunctions } from './server/vitePlugins.js'

// https://vite.dev/config/
// basic-ssl serves dev over HTTPS (self-signed cert) — required for iOS to
// show the DeviceOrientation permission prompt when testing on a phone.
export default defineConfig(({ mode }) => {
  // The server code reads process.env, as it does on Vercel. No VITE_ prefix on
  // the key: Vite only exposes VITE_ variables to the browser bundle.
  // Restart after editing .env.
  const { ARENA_API_KEY, VITE_GROUP_SLUG } = loadEnv(mode, process.cwd(), '')
  if (ARENA_API_KEY) process.env.ARENA_API_KEY = ARENA_API_KEY
  if (VITE_GROUP_SLUG) process.env.VITE_GROUP_SLUG = VITE_GROUP_SLUG

  return {
    plugins: [
      react(),
      basicSsl(),
      vercelFunctions({
        '/api/arena': arena,
        '/llms.txt': llms,
        '/sitemap.xml': sitemap,
      }),
      llmsFile(),
      finishHtml(),
    ],
  }
})
