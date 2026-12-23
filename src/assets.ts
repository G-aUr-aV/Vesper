// The standalone exporter embeds these same assets in a file URL friendly map.
declare global {
  interface Window {
    vesperArt?: Record<string, string>
  }
}
export function art(name: string) {
  if (import.meta.env.PROD && name.endsWith('.png')) name = name.slice(0, -4) + '.webp'
  return window.vesperArt?.[name] ?? './art/' + name + '?v=5'
}
