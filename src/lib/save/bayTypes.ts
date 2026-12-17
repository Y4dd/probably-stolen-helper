// TEMPORARY copy of the bay layout contract (src/features/bay/model.ts, wave 2).
// Swap imports to '../../features/bay/model' once that file lands, then delete this one.
export type BayKind = 'bloc' | 'target' | 'other' // bloc = PowerBloc; target = chargeable (machine with a cell, loose energy cell)
export type BayItem = {
  uid: string
  catalogId: string
  name: string
  w: number // unrotated footprint
  h: number
  x: number // top-left grid cell after rotation
  y: number
  rot: 0 | 1 | 2 | 3 // 1 and 3 swap w and h
  kind: BayKind
  cells?: [number, number][] // unrotated mask for non-rectangular items, relative to top-left
}
export type Bay = { name: string; w: number; h: number; items: BayItem[] }
export type BayStore = { bays: Bay[]; active: number }
