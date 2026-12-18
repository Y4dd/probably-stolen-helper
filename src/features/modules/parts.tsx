// Bay drawings shared by the one-machine planner and the whole-shop planner.
import { type CSSProperties } from 'react'
import { nameOf, typeColor } from './helpers'
import { type Layout, type Placed } from './layout'

const pieceName = (p: Placed) => (p.piece.kind === 'node' ? 'Node' : nameOf(p.piece))
const pieceColor = (p: Placed) => typeColor(p.piece.kind === 'node' ? 'node-small' : p.piece.kind, p.piece.stats)
const mark = (name: string) => (name === 'Node' ? 'N' : name.slice(0, 2))

export function Mini({ cells, color }: { cells: [number, number][]; color: string }) {
  const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1
  return (
    <span className="mod-mini" style={{ gridTemplateColumns: `repeat(${w}, 7px)`, gridTemplateRows: `repeat(${h}, 7px)` }} aria-hidden="true">
      {cells.map(([x, y]) => <i key={`${x},${y}`} style={{ gridColumn: x + 1, gridRow: y + 1, background: color }} />)}
    </span>
  )
}

export function BayGrid({ mask, layout }: { mask: boolean[][]; layout: Layout }) {
  const owner = new Map<string, number>()
  layout.placed.forEach((p, i) => p.cells.forEach(([x, y]) => owner.set(`${x},${y}`, i)))
  const W = mask[0].length
  return (
    <div className="mod-bay" style={{ gridTemplateColumns: `repeat(${W}, 1fr)`, '--bw': W } as CSSProperties} role="img" aria-label={`Bay layout: ${layout.placed.map(pieceName).join(', ') || 'empty'}`}>
      {mask.flatMap((row, y) =>
        row.map((ok, x) => {
          const i = owner.get(`${x},${y}`)
          if (!ok) return <span key={`${x},${y}`} className="mod-cell is-blocked" />
          if (i === undefined) return <span key={`${x},${y}`} className="mod-cell" />
          const p = layout.placed[i]
          const same = (dx: number, dy: number) => owner.get(`${x + dx},${y + dy}`) === i
          const first = p.cells[0][0] === x && p.cells[0][1] === y
          return (
            <span
              key={`${x},${y}`}
              title={pieceName(p)}
              className={`mod-cell is-piece ${p.piece.kind === 'node' ? 'is-node' : ''} ${same(1, 0) ? 'join-r' : ''} ${same(0, 1) ? 'join-b' : ''} ${same(1, 0) && same(0, 1) && same(1, 1) ? 'join-rb' : ''}`}
              style={{
                '--c': pieceColor(p),
                borderTopLeftRadius: same(0, -1) || same(-1, 0) ? 0 : undefined,
                borderTopRightRadius: same(0, -1) || same(1, 0) ? 0 : undefined,
                borderBottomLeftRadius: same(0, 1) || same(-1, 0) ? 0 : undefined,
                borderBottomRightRadius: same(0, 1) || same(1, 0) ? 0 : undefined,
              } as CSSProperties}
            >
              {first && <b>{mark(pieceName(p))}</b>}
            </span>
          )
        }),
      )}
    </div>
  )
}

/** A machine's bay at a glance, small enough for a list row: each piece in its cap colour, no labels. */
export function BayThumb({ mask, placed }: { mask: boolean[][]; placed: Placed[] }) {
  const color = new Map<string, string>()
  placed.forEach((p) => p.cells.forEach(([x, y]) => color.set(`${x},${y}`, pieceColor(p))))
  return (
    <span className="mod-thumb" style={{ gridTemplateColumns: `repeat(${mask[0].length}, 5px)` }} aria-hidden="true">
      {mask.flatMap((row, y) =>
        row.map((ok, x) => <i key={`${x},${y}`} className={ok ? undefined : 'is-blocked'} style={color.has(`${x},${y}`) ? { background: color.get(`${x},${y}`) } : undefined} />),
      )}
    </span>
  )
}

/** Names the two-letter marks on the grid: one entry per kind of piece placed. */
export function BayKey({ layout }: { layout: Layout }) {
  const seen = new Map(layout.placed.map((p) => [pieceName(p), pieceColor(p)]))
  if (seen.size === 0) return null
  return (
    <ul className="mod-key fine" aria-label="Key to the layout">
      {[...seen].map(([name, color]) => (
        <li key={name}>
          <i className="mod-dot" style={{ '--chip': color } as CSSProperties} aria-hidden="true" />
          <b>{mark(name)}</b> {name}
        </li>
      ))}
    </ul>
  )
}
