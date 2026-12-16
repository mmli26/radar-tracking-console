import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // relative paths, so the recorded version works from any folder on a host
  plugins: [react()],
  server: {
    proxy: { '/ws': { target: 'ws://127.0.0.1:8000', ws: true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
})
