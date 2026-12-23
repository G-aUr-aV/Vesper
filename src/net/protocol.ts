import type { Arena } from '../arenas.ts'
import type { Identity } from '../sim/moves.ts'
import type { Look } from '../progress.ts'
import type { Side } from '../sim/fight.ts'
import type { Packet } from './rollback.ts'
export const wireVersion = 5
export const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const codePattern = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/
export type Rank = { handle: string; rating: number; wins: number; played: number }
export type Listing = { profile: Rank; leaders: Rank[] }
export type LobbyData = {
  code: string
  seat: Side
  arena: Arena
  hero: Identity
  rival: Identity
  direct: boolean
  ranked: boolean
  status: 'open' | 'paired' | 'ready' | 'closed' | 'done'
  peer?: Rank
  looks: [Look, Look]
  signal?: string
  packet?: Packet
  winner: Side | null
  change: number | null
}
export type RequestData = {
  action: 'rank' | 'create' | 'queue' | 'join' | 'sync' | 'leave' | 'report'
  hero?: Identity
  arena?: Arena
  look?: Look
  code?: string
  signal?: string
  direct?: boolean
  packet?: Packet
  tape?: number[]
  connected?: boolean
}
