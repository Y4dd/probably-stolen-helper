// Helpers shared by the one-machine planner and the whole-shop planner.
import { TYPE_COLOR, type Stats } from './data'
import { moduleById } from './calc'
import { type Piece } from './layout'

export const STAT = { p: 'Performance', e: 'Efficiency', q: 'Quality' } as const
export const KEYS = ['p', 'e', 'q'] as const
export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
/** Short stat line such as "-20E +10Q"; empty when every stat is 0. */
export const statTag = (s: Stats) => KEYS.filter((k) => s[k]).map((k) => `${signed(s[k])}${k.toUpperCase()}`).join(' ')
/** The same in words, for a tooltip: "Performance +45%, Efficiency -105%". */
export const statTitle = (s: Stats) => KEYS.filter((k) => s[k]).map((k) => `${STAT[k]} ${signed(s[k])}%`).join(', ')

export const KIND_NAME = (kind: string) => (kind === 'node-small' ? 'Node (Small)' : kind === 'node-medium' ? 'Node (Medium)' : kind === 'node' ? 'Node' : (moduleById(kind)?.name ?? kind))
export const isNode = (kind: string) => kind.startsWith('node')
/** Cap colour as in game: red Performance, gold Quality, green Efficiency, purple glitched. */
export function typeColor(kind: string, stats?: Stats): string {
  if (isNode(kind)) return TYPE_COLOR.node
  if (kind === 'corrupted') return TYPE_COLOR.glitched
  const s = stats ?? moduleById(kind)?.stats ?? { p: 0, e: 0, q: 0 }
  const top = KEYS.reduce((a, k) => (s[k] > s[a] ? k : a), 'p' as 'p' | 'e' | 'q')
  return TYPE_COLOR[top]
}
/** Name to show: ours for known modules, the game's for others read from a save. */
export const nameOf = (o: { kind: string; name?: string }) => (moduleById(o.kind) || isNode(o.kind) ? KIND_NAME(o.kind) : (o.name ?? o.kind))
/** Strength follows size in the saves checked: 3-cell basic modules are 75%, 5-cell advanced ones 125%. */
export const strengthFor = (kind: string, cells: number): Piece['shape'] =>
  ['performance', 'efficiency', 'quality'].includes(kind) && cells === 3 ? 'weak' : ['overclock', 'eco', 'refinement'].includes(kind) && cells === 5 ? 'strong' : 'normal'
export const toPiece = (o: Owned): Piece => ({ ...o, kind: isNode(o.kind) ? 'node' : o.kind })

export type Owned = Piece // kind keeps node-small / node-medium for display

