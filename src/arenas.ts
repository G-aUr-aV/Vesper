// `u` and `v` are the spot on the painting that a fight opens on. `low` is how
// far down it a fight sees, where there is something worth seeing.
export const arenas = {
  panorama: { name: 'Midnight District', place: 'Tokyo · Rooftop', u: 0.2535, v: 0 },
  shrine: { name: 'Moon Gate', place: 'Lake Suwa · Shrine', u: 0.502, v: 0.005 },
  neon: { name: 'Koi Express', place: 'Osaka · Skyrail', u: 0.45, v: 0.03, low: -0.05 },
  summit: { name: 'Cloudbreak', place: 'Hakuba · Summit', u: 0.563, v: 0.06, low: -0.035 },
  tide: { name: 'Solstice Bay', place: 'Ishigaki · Shore', u: 0.51, v: 0 },
  evenfall: { name: 'Evenfall', place: 'Above every city · Dusk', u: 0.5, v: 0.02 },
}
export type Arena = keyof typeof arenas
// Where the last fight is. It is never on offer online, where the other side may
// not have climbed that far.
export const crown = 'evenfall'
export const venues: Arena[] = (Object.keys(arenas) as Arena[]).filter((id) => id !== crown)
