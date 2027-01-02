import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { walletPwa } from './pwa-build.ts'

const apiProxy = {
  '/api': {
    target: 'http://localhost:8080',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

export default defineConfig({
  plugins: [react(), walletPwa()],
  server: {
    proxy: apiProxy,
  },
  // Serve the production build locally while keeping the backend API connected.
  preview: {
    port: 4173,
    strictPort: true,
    proxy: apiProxy,
  },
})
