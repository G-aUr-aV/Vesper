import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
// Both renderer backends are part of the single offline script. Keep a
// small margin above its measured 1 MB minified size.
export default defineConfig({
  base: './',
  // The reference decoder is the package's JS fallback for hosts that
  // disable WebAssembly. It is shipped but has no public exports subpath.
  resolve: {
    alias: {
      'meshopt-js': fileURLToPath(
        new URL('./node_modules/meshoptimizer/meshopt_decoder_reference.js', import.meta.url),
      ),
    },
  },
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
