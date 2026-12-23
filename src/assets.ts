// The standalone exporter embeds these same assets in a file URL friendly map.
declare global {
  interface Window {
    vesperArt?: Record<string, string>
  }
}
export function art(name: string) {
  return window.vesperArt?.[name] ?? './art/' + name + '?v=4'
}
