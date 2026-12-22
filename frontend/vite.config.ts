import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const port = Number(loadEnv(mode, '../backend', 'PORT').PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 8080) {
    throw new Error('Choose a valid backend PORT other than 8080')
  }
  const server = {
    host: '127.0.0.1',
    port: 8080,
    strictPort: true,
    cors: false,
    proxy: {
      '/api': { target: `http://127.0.0.1:${port}`, changeOrigin: true },
    },
  }
  return { plugins: [react()], server, preview: server }
})
