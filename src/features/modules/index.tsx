import { useMemo, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { machineColor } from '../energy/meter'
import { ACHIEVEMENT, BAY, FOOTPRINTS, MACHINES, MODULES, NODES, SHAPES, SOURCES, TRAIT_NOTES, TRAITS, TYPE_COLOR, type Machine, type SourceKey, type Stats, type Target, type Trait } from './data'
import { bestFor, effective, moduleById, powerUse, reached } from './calc'
import { baseStats, bayMask, bestLayout, type Goal, type Layout, type Piece } from './layout'
import './modules.css'

const STAT = { p: 'Performance', e: 'Efficiency', q: 'Quality' } as const
const KEYS = ['p', 'e', 'q'] as const
// Suggestions use modules a player can buy; cores and corrupted ones are listed in the guide only.
const POOL = MODULES.filter((m) => m.value <= 125 && m.id !== 'corrupted' && !m.unverified)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const round = (n: number) => Math.round(n * 10) / 10
const swatch = (name: string) => ({ '--part': machineColor(name) }) as CSSProperties

function X() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

function Sources({ keys }: { keys: SourceKey[] }) {
  return (
    <p className="mod-src">
      Sources:{' '}
      {keys.map((k, i) => (
        <span key={k}>
          {i > 0 && ', '}
          <a href={SOURCES[k].url} target="_blank" rel="noreferrer">{SOURCES[k].title}</a>
        </span>
      ))}
    </p>
  )
}

function StatChips({ s }: { s: Stats }) {
  return (
    <span className="mod-chips">
      {KEYS.filter((k) => s[k] !== 0).map((k) => (
        <span key={k} className={`mod-chip ${s[k] > 0 ? 'is-up' : 'is-down'}`}>{signed(s[k])} {k.toUpperCase()}</span>
      ))}
      {KEYS.every((k) => s[k] === 0) && <span className="muted">no stats</span>}
    </span>
  )
}

function TargetRow({ t, total }: { t: Target; total: Stats }) {
  const done = reached(total, t)
  const now = total[t.stat]
  const best = done ? [] : bestFor(total, t, POOL).slice(0, 2)
  return (
    <li className={`mod-target ${done ? 'is-done' : ''}`}>
      <div className="mod-target-head">
        <span className="mod-target-name">
          {t.label}
          {t.unverified && <span className="sticker tone-unverified">unverified</span>}
        </span>
        <span className="mod-target-need">
          <b>{t.need}</b> {STAT[t.stat]}
        </span>
      </div>
      <span className="mod-bar" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(100, (now / t.need) * 100))}%` }} />
      </span>
      <p className="mod-target-how">
        {done ? (
          <span className="mod-ok">Reached</span>
        ) : (
          <>
            {signed(t.need - now)} to go:{' '}
            {best.map((b, i) => (
              <span key={b.module.id}>
                {i > 0 && ' or '}
                <b>{b.count}</b> {b.module.name}
              </span>
            ))}
          </>
        )}
      </p>
    </li>
  )
}

const KIND_NAME = (kind: string) => (kind === 'node-small' ? 'Node (Small)' : kind === 'node-medium' ? 'Node (Medium)' : (moduleById(kind)?.name ?? kind))
const isNode = (kind: string) => kind.startsWith('node')
/** Cap colour as in game: red Performance, gold Quality, green Efficiency, purple glitched. */
function typeColor(kind: string): string {
  if (isNode(kind)) return TYPE_COLOR.node
  if (kind === 'corrupted') return TYPE_COLOR.glitched
  const s = moduleById(kind)?.stats ?? { p: 0, e: 0, q: 0 }
  const top = KEYS.reduce((a, k) => (s[k] > s[a] ? k : a), 'p' as 'p' | 'e' | 'q')
  return TYPE_COLOR[top]
}
const toPiece = (o: Owned): Piece => ({ ...o, kind: isNode(o.kind) ? 'node' : o.kind })

type Owned = Piece // kind keeps node-small / node-medium for display

function Mini({ cells, color }: { cells: [number, number][]; color: string }) {
  const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1
  return (
    <span className="mod-mini" style={{ gridTemplateColumns: `repeat(${w}, 7px)`, gridTemplateRows: `repeat(${h}, 7px)` }} aria-hidden="true">
      {cells.map(([x, y]) => <i key={`${x},${y}`} style={{ gridColumn: x + 1, gridRow: y + 1, background: color }} />)}
    </span>
  )
}

function BayGrid({ mask, layout }: { mask: boolean[][]; layout: Layout }) {
  const owner = new Map<string, number>()
  layout.placed.forEach((p, i) => p.cells.forEach(([x, y]) => owner.set(`${x},${y}`, i)))
  const W = mask[0].length
  return (
    <div className="mod-bay" style={{ gridTemplateColumns: `repeat(${W}, 1fr)`, '--bw': W } as CSSProperties} role="img" aria-label={`Bay layout: ${layout.placed.map((p) => KIND_NAME(p.piece.kind === 'node' ? (p.piece.cells.length > 1 ? 'node-medium' : 'node-small') : p.piece.kind)).join(', ') || 'empty'}`}>
      {mask.flatMap((row, y) =>
        row.map((ok, x) => {
          const i = owner.get(`${x},${y}`)
          if (!ok) return <span key={`${x},${y}`} className="mod-cell is-blocked" />
          if (i === undefined) return <span key={`${x},${y}`} className="mod-cell" />
          const p = layout.placed[i]
          const same = (dx: number, dy: number) => owner.get(`${x + dx},${y + dy}`) === i
          const first = p.cells[0][0] === x && p.cells[0][1] === y
          const kind = p.piece.kind === 'node' ? 'node-small' : p.piece.kind
          return (
            <span
              key={`${x},${y}`}
              className={`mod-cell is-piece ${p.piece.kind === 'node' ? 'is-node' : ''} ${same(1, 0) ? 'join-r' : ''} ${same(0, 1) ? 'join-b' : ''}`}
              style={{
                '--c': typeColor(kind),
                borderTopLeftRadius: same(0, -1) || same(-1, 0) ? 0 : undefined,
                borderTopRightRadius: same(0, -1) || same(1, 0) ? 0 : undefined,
                borderBottomLeftRadius: same(0, 1) || same(-1, 0) ? 0 : undefined,
                borderBottomRightRadius: same(0, 1) || same(1, 0) ? 0 : undefined,
              } as CSSProperties}
            >
              {first && <b>{p.piece.kind === 'node' ? 'N' : (moduleById(p.piece.kind)?.name ?? '?').slice(0, 2)}</b>}
            </span>
          )
        }),
      )}
    </div>
  )
}

export default function Modules() {
  const [machineId, setMachineId] = useLocalStorage<string>('modules:machine', MACHINES[0].id)
  const [all, setAll] = useLocalStorage<Record<string, Owned[]>>('modules:owned', {})
  const [stage, setStage] = useLocalStorage<1 | 2 | 3>('modules:stage', 1)
  const [goals, setGoals] = useLocalStorage<Record<string, Goal>>('modules:goal', {})
  const m: Machine = MACHINES.find((x) => x.id === machineId) ?? MACHINES[0]
  const owned = useMemo(() => (Array.isArray(all[m.id]) ? all[m.id] : []), [all, m.id])
  const setOwned = (f: (s: Owned[]) => Owned[]) => setAll({ ...all, [m.id]: f(owned) })
  const edit = (id: number, patch: Partial<Owned>) => setOwned((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const goal: Goal = goals[m.id] ?? m.targets[0]?.stat ?? (m.weight.q > 0 ? 'q' : 'p')
  const evaporator = m.bay === 'evaporator'
  const mask = useMemo(() => bayMask(stage, evaporator), [stage, evaporator])
  const layout = useMemo(() => bestLayout(owned.map(toPiece), mask, goal, m.weight), [owned, mask, goal, m.weight])

  const total = layout.total
  const eff = effective(m, total)
  const power = powerUse(m, total)
  const count = owned.reduce((n, s) => n + s.count, 0)
  const targets = [...m.targets, { label: ACHIEVEMENT.label, stat: 'q' as const, need: ACHIEVEMENT.need }]
  const leftOut = layout.left.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.piece.id]: (acc[l.piece.id] ?? 0) + 1 }), {})

  const add = (kind: string) => {
    if (!kind) return
    const node = NODES.find((n) => n.id === kind)
    setOwned((s) => [...s, { id: Date.now(), kind, cells: node ? node.cells : FOOTPRINTS[1].cells, count: 1, shape: 'normal', traits: [] }])
  }
  const setTrait = (s: Owned, i: number, v: string) => {
    const traits = [...s.traits]
    if (v) traits[i] = v as Trait
    else traits.splice(i, 1)
    edit(s.id, { traits: [...new Set(traits.filter(Boolean))] })
  }

  return (
    <div className="mod">
      <h2>Modules</h2>
      <p className="mod-intro">Pick a machine and add the modules you own. You get the best way to lay them out, and what each upgrade still needs.</p>

      <nav className="mod-machines" aria-label="Machine">
        {MACHINES.map((x) => (
          <button key={x.id} type="button" className="mod-machine" aria-pressed={x.id === m.id} style={swatch(x.name)} onClick={() => setMachineId(x.id)}>
            {x.name}
          </button>
        ))}
      </nav>

      <div className="mod-work">
        <section className="win mod-plan" aria-labelledby="mod-plan-h" style={swatch(m.name)}>
          <h3 className="win-title mod-title" id="mod-plan-h">
            Your modules
            <span className="win-meta">{count} owned</span>
          </h3>
          <div className="win-body">
            <div className="mod-toolbar">
              <label>
                <span>Add</span>
                <select value="" onChange={(e) => add(e.target.value)}>
                  <option value="">+ Module or node…</option>
                  <optgroup label="Modules">
                    {MODULES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} ({KEYS.filter((k) => x.stats[k]).map((k) => `${signed(x.stats[k])} ${k.toUpperCase()}`).join(', ') || 'no stats'})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Nodes">
                    {NODES.map((n) => <option key={n.id} value={n.id}>{n.name} ({n.cells.length} cell{n.cells.length > 1 ? 's' : ''})</option>)}
                  </optgroup>
                </select>
              </label>
              {!evaporator && (
                <label>
                  <span>Bay</span>
                  <select value={stage} onChange={(e) => setStage(Number(e.target.value) as 1 | 2 | 3)}>
                    <option value={1}>26 cells (new)</option>
                    <option value={2}>31 cells (1 kit)</option>
                    <option value={3}>35 cells (2 kits)</option>
                  </select>
                </label>
              )}
            </div>

            {owned.length === 0 ? (
              <p className="mod-empty">Add the modules and nodes you have. For each one, pick the shape you see in game.</p>
            ) : (
              <ul className="mod-slots">
                {owned.map((s) => {
                  const node = isNode(s.kind)
                  const name = KIND_NAME(s.kind)
                  const fp = FOOTPRINTS.find((f) => JSON.stringify(f.cells) === JSON.stringify(s.cells))?.id ?? '2'
                  return (
                    <li key={s.id} className="mod-slot" style={{ '--c': typeColor(s.kind) } as CSSProperties}>
                      <div className="mod-slot-head">
                        <span className="mod-slot-name">
                          <Mini cells={s.cells} color={typeColor(s.kind)} />
                          {name}
                        </span>
                        <span className="mod-chips">
                          {!node && <StatChips s={baseStats(toPiece(s))} />}
                          {leftOut[s.id] ? <span className="sticker tone-warn">{leftOut[s.id]} left out</span> : null}
                        </span>
                        <span className="mod-stepper">
                          <button type="button" aria-label={`One fewer ${name}`} onClick={() => (s.count > 1 ? edit(s.id, { count: s.count - 1 }) : setOwned((l) => l.filter((x) => x.id !== s.id)))}>−</button>
                          <span aria-live="polite">{s.count}</span>
                          <button type="button" aria-label={`One more ${name}`} onClick={() => edit(s.id, { count: s.count + 1 })}>+</button>
                        </span>
                        <button type="button" className="mod-x" aria-label={`Remove ${name}`} onClick={() => setOwned((l) => l.filter((x) => x.id !== s.id))}>
                          <X />
                        </button>
                      </div>
                      <div className="mod-slot-fields">
                        {!node && (
                          <label>
                            <span>Shape</span>
                            <select value={fp} onChange={(e) => edit(s.id, { cells: FOOTPRINTS.find((f) => f.id === e.target.value)!.cells })}>
                              {FOOTPRINTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                            </select>
                          </label>
                        )}
                        {!node && (
                          <label>
                            <span>Strength</span>
                            <select value={s.shape} onChange={(e) => edit(s.id, { shape: e.target.value as Owned['shape'] })}>
                              {SHAPES.map((x) => <option key={x.id} value={x.id}>{Math.round(x.mult * 100)}%</option>)}
                            </select>
                          </label>
                        )}
                        {[0, 1].map((i) => (
                          <label key={i}>
                            <span>Trait {i + 1}</span>
                            <select value={s.traits[i] ?? ''} onChange={(e) => setTrait(s, i, e.target.value)} disabled={i === 1 && !s.traits[0]}>
                              <option value="">None</option>
                              {TRAITS.filter((t) => (t.id === 'support-node') === node).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                          </label>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {owned.length > 0 && <button type="button" className="mod-clear" onClick={() => setOwned(() => [])}>Clear all</button>}
          </div>
        </section>

        <section className="win mod-result" aria-labelledby="mod-result-h">
          <h3 className="win-title" id="mod-result-h">
            Best layout: {m.name}
            <span className="win-meta">{layout.placed.length} placed</span>
          </h3>
          <div className="win-body">
            <div className="mod-goal" role="group" aria-label="Make the most of">
              <span>Make the most of</span>
              {KEYS.filter((k) => m.weight[k] > 0).map((k) => (
                <button key={k} type="button" aria-pressed={goal === k} onClick={() => setGoals({ ...goals, [m.id]: k })} style={{ '--c': TYPE_COLOR[k] } as CSSProperties}>
                  {STAT[k]}
                </button>
              ))}
            </div>
            <BayGrid mask={mask} layout={layout} />
            <dl className="mod-totals">
              {KEYS.map((k) => (
                <div key={k} className={`mod-total ${m.weight[k] === 0 ? 'is-off' : ''}`}>
                  <dt>{STAT[k]}</dt>
                  <dd>
                    <b className={total[k] > 0 ? 'tone-up' : total[k] < 0 ? 'tone-down' : ''}>{signed(total[k])}%</b>
                    {m.weight[k] !== 1 && m.weight[k] !== 0 && <small>{signed(round(eff[k]))}% counts</small>}
                  </dd>
                  <p>{m.does[k]}</p>
                </div>
              ))}
              <div className="mod-total">
                <dt>Power</dt>
                <dd>
                  <b className={power < m.power ? 'tone-up' : power > m.power ? 'tone-down' : ''}>{power}</b> kJ
                </dd>
                <p>{m.power} kJ a night without modules.</p>
              </div>
            </dl>
            {layout.left.length > 0 && (
              <p className="mod-note">
                Left out:{' '}
                {Object.entries(leftOut)
                  .map(([id, n]) => {
                    const o = owned.find((x) => String(x.id) === id)
                    const hurts = o && baseStats(toPiece(o))[goal] < 0
                    return `${n} × ${KIND_NAME(o?.kind ?? '')} (${hurts ? `would lower ${STAT[goal]}` : 'no room left'})`
                  })
                  .join(', ')}
                .
              </p>
            )}
            <p className="mod-fine">
              Nodes do nothing alone: they lift Receiver modules they touch, and a Support Node takes 20% of its neighbours. Top and Side Mount modules go on the top and left edges.
            </p>
          </div>
        </section>
      </div>

      <section className="win mod-goals" aria-labelledby="mod-goals-h">
        <h3 className="win-title" id="mod-goals-h">What you need on the {m.name}</h3>
        <div className="win-body">
          {m.targets.length > 0 ? null : (
            <p className="mod-fine">No upgrade thresholds are known for this machine; more Performance or Quality simply helps.</p>
          )}
          <ul className="mod-targets">
            {targets.map((t) => <TargetRow key={t.label} t={t} total={total} />)}
          </ul>
          <p className="mod-fine">
            Amounts are module % before the machine's weighting, as the guides give them. "To go" counts plain modules you can
            buy on top of the layout above; side effects (Refinement costs Efficiency) are not counted.
          </p>
          {m.note && <p className="mod-note">{m.note}</p>}
          <Sources keys={m.sources} />
        </div>
      </section>

      <section className="win mod-guide" aria-labelledby="mod-guide-h">
        <h3 className="win-title" id="mod-guide-h">Module guide</h3>
        <div className="win-body">
          <div className="mod-table-wrap">
            <table className="mod-table">
              <thead>
                <tr>
                  <th scope="col">Module</th>
                  <th scope="col">P</th>
                  <th scope="col">E</th>
                  <th scope="col">Q</th>
                  <th scope="col">Value</th>
                  <th scope="col" className="mod-where">Where to get</th>
                </tr>
              </thead>
              <tbody>
                {MODULES.map((x) => (
                  <tr key={x.id}>
                    <th scope="row">
                      {x.name}
                      {x.unverified && <span className="sticker tone-unverified" title={x.note}>unverified</span>}
                    </th>
                    {KEYS.map((k) => (
                      <td key={k} className={x.stats[k] > 0 ? 'tone-up' : x.stats[k] < 0 ? 'tone-down' : 'muted'}>{x.stats[k] ? signed(x.stats[k]) : '–'}</td>
                    ))}
                    <td>{x.value}</td>
                    <td className="mod-where">{x.where}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mod-guide-cols">
            <div>
              <h4>How modules add up</h4>
              <ul className="mod-list">
                <li>Every module's % is added together; two +16 Performance modules make +32.</li>
                <li>Each machine weights the totals: Quality counts a quarter on the 3D Printer, half on Hydroponics, DNA and Mirage.</li>
                <li>Efficiency saves 1 kJ for each whole step of the machine's power, never below 1 kJ a night.</li>
                <li>Nodes (Small, Medium; 50 each) do nothing alone. A Receiver module gains 10% per node it touches; a Support Node gains 20% of the touching modules' stats.</li>
                <li>Only shared edges count, not corners.</li>
              </ul>
              <h4>The bay</h4>
              <p className="mod-fine">{BAY.text} {BAY.evaporator}</p>
              <Sources keys={BAY.sources} />
            </div>
            <div>
              <h4>Traits (from day 21, up to two)</h4>
              <ul className="mod-list">
                {TRAITS.map((t) => (
                  <li key={t.id}>
                    <b>{t.name}</b>
                    {t.unverified && <span className="sticker tone-unverified">unverified</span>}: {t.text}
                  </li>
                ))}
              </ul>
              <p className="mod-fine">{TRAIT_NOTES} Shapes: {SHAPES.slice(1).map((s) => `${s.name}: ${s.text}`).join(' ')}</p>
            </div>
          </div>
          <Sources keys={['allthings', 'psgModules', 'psGuide', 'gamertw', 'gamesgg', 'psWiki']} />
        </div>
      </section>
    </div>
  )
}
