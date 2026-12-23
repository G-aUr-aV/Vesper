import { defineConfig } from 'vite'
// Both renderer backends are part of the single offline script. Keep a
// small margin above its measured 1 MB minified size.
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1050 },
})
