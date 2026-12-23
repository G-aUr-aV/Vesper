import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { existsSync, mkdirSync } from 'node:fs'
export async function browserFor(api = 'gl', options = {}) {
  const flags =
    api === 'gl'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [
          '--enable-unsafe-swiftshader',
          '--ignore-gpu-blocklist',
          '--enable-unsafe-webgpu',
          '--use-angle=vulkan',
          '--enable-features=Vulkan',
          '--use-vulkan=swiftshader',
        ]
  const executablePath =
    process.env.CHROME_PATH ||
    [
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find(existsSync)
  return chromium.launch({ executablePath, args: flags, ...options })
}
export async function serve() {
  mkdirSync('.temp', { recursive: true })
  const server = await createServer({
    server: { host: '127.0.0.1', port: 5189, hmr: false },
    logLevel: 'error',
  })
  await server.listen()
  return { server, url: server.resolvedUrls.local[0] }
}
