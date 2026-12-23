export const arenas = {
  panorama: { name: 'Midnight District', place: 'Tokyo · Rooftop', u: 0.2535, v: 0 },
  shrine: { name: 'Moon Gate', place: 'Lake Suwa · Shrine', u: 0.502, v: 0.005 },
  neon: { name: 'Koi Express', place: 'Osaka · Skyrail', u: 0.45, v: 0.03 },
  summit: { name: 'Cloudbreak', place: 'Hakuba · Summit', u: 0.563, v: 0.06 },
  tide: { name: 'Solstice Bay', place: 'Ishigaki · Shore', u: 0.51, v: 0 },
}
export type Arena = keyof typeof arenas
export const venues = Object.keys(arenas) as Arena[]
