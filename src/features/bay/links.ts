// Where each kJ comes from, as geometry: one link per PowerBloc and chargeable item that touch, with the point on
// their shared edge to mark on the bay. View only: scoreBay stays the source of the numbers (links.test.ts keeps them equal).
import { cellsOf, type BayItem } from './model'

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** x, y are in cells from the bay's top-left corner, on the edge the two parts share. */
export type Link = { bloc: string; target: string; x: number; y: number }

export function links(items: BayItem[]): Link[] {
  const own = new Map<string, BayItem>()
  for (const it of items) for (const [x, y] of cellsOf(it)) own.set(x + ',' + y, it)
  const out: Link[] = []
  for (const b of items) {
    if (b.kind !== 'bloc') continue
    const touch = new Map<string, [number, number][]>()
    for (const [x, y] of cellsOf(b))
      for (const [dx, dy] of DIRS) {
        const o = own.get(x + dx + ',' + (y + dy))
        if (!o || o === b || o.kind !== 'target') continue
        touch.set(o.uid, [...(touch.get(o.uid) ?? []), [x + 0.5 + dx / 2, y + 0.5 + dy / 2]])
      }
    for (const [target, pts] of touch) {
      // the middle of the first side they share (a part that wraps a corner still gets one mark, on an edge)
      const upright = Number.isInteger(pts[0][0])
      const side = pts.filter((p) => (upright ? p[0] === pts[0][0] : p[1] === pts[0][1]))
      const mid = (k: 0 | 1) => side.reduce((s, p) => s + p[k], 0) / side.length
      out.push({ bloc: b.uid, target, x: mid(0), y: mid(1) })
    }
  }
  return out
}
