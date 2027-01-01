// From the friendliest corner to the hardest.
export const levels = ['rookie', 'rival', 'veteran', 'ace'] as const
export type Difficulty = (typeof levels)[number]
