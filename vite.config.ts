import { defineConfig } from 'vite'
// Both renderer backends are part of the single offline script. Keep a
// small margin above its measured 1 MB minified size.
export default defineConfig({
  base: './',
  // Optional. This API is never bundled into the standalone game.
  plugins: [
    {
      name: 'vesper-lobby',
      apply: 'serve',
      async configureServer(server) {
        const { middleware } = await import('./server/http.mjs')
        const local = middleware()
        server.middlewares.use(local.handler)
        server.httpServer?.once('close', local.close)
      },
    },
  ],
  server: { host: '127.0.0.1' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1150 },
})
