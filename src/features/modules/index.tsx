import { useMemo, useState, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { machineColor } from '../energy/meter'
import { ACHIEVEMENT, BAY, FOOTPRINTS, MACHINES, MODULES, NODES, SHAPES, SOURCES, TRAIT_NOTES, TRAITS, TYPE_COLOR, type Machine, type SourceKey, type Stats, type Target, type Trait } from './data'
import { bestFor, effective, moduleById, powerUse, reached } from './calc'
import { baseStats, bayMask, bestLayout, type Goal } from './layout'
import { BayGrid, Mini } from './parts'
import { KEYS, KIND_NAME, nameOf, signed, STAT, strengthFor, toPiece, typeColor, isNode, type Owned } from './helpers'
import ShopView from './shop'
import './modules.css'

// Suggestions use modules a player can buy; cores and corrupted ones are listed in the guide only.
const POOL = MODULES.filter((m) => m.value <= 125 && m.id !== 'corrupted' && !m.unverified)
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

export default function Modules() {
  const [machineId, setMachineId] = useLocalStorage<string>('modules:machine', MACHINES[0].id)
  const [all, setAll] = useLocalStorage<Record<string, Owned[]>>('modules:owned', {})
  const [stages, setStages] = useLocalStorage<Record<string, 1 | 2 | 3>>('modules:stages', {})
  const [spares, setSpares] = useLocalStorage<Owned[]>('modules:spares', [])
  const [selected, setSelected] = useState<number | null>(null)
  const [view, setView] = useLocalStorage<'one' | 'shop'>('modules:view', spares.length > 0 ? 'shop' : 'one') // a fresh save with spares opens on the plan that uses them
  const [goals, setGoals] = useLocalStorage<Record<string, Goal>>('modules:goal', {})
  const m: Machine = MACHINES.find((x) => x.id === machineId) ?? MACHINES[0]
  const owned = useMemo(() => (Array.isArray(all[m.id]) ? all[m.id] : []), [all, m.id])
  const setOwned = (f: (s: Owned[]) => Owned[]) => setAll({ ...all, [m.id]: f(owned) })
  const edit = (id: number, patch: Partial<Owned>) => setOwned((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const stage = stages[m.id] ?? 1
  const setStage = (st: 1 | 2 | 3) => setStages({ ...stages, [m.id]: st })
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
  const leftFits = new Set(layout.left.filter((l) => l.fits).map((l) => l.piece.id))
  /** Why a module that fits was left out: what it gives the goal against what it costs. */
  const whyLeft = (st: Stats) => {
    const gain = KEYS.filter((k) => st[k] > 0 && m.weight[k] > 0).map((k) => `${signed(st[k])} ${STAT[k]}`)
    const cost = KEYS.filter((k) => st[k] < 0 && m.weight[k] > 0).map((k) => `${-st[k]} ${STAT[k]}`)
    return `It fits, but you asked for the most ${STAT[goal]}: it gives ${st[goal] > 0 ? signed(st[goal]) : 'no'} ${STAT[goal]}${cost.length ? ` and costs ${cost.join(', ')}` : ''}${gain.length && st[goal] <= 0 ? ` (its ${gain.join(', ')} doesn't count toward ${STAT[goal]})` : ''}, so leaving it out scores higher.`
  }

  const toggleTrait = (s: Owned, t: Trait) =>
    edit(s.id, { traits: s.traits.includes(t) ? s.traits.filter((x) => x !== t) : [...s.traits, t].slice(0, 2) })
  const add = (kind: string) => {
    const node = NODES.find((n) => n.id === kind)
    const plain = owned.find((o) => o.kind === kind && !o.stats && o.traits.length === 0 && o.shape === 'normal')
    if (plain) return edit(plain.id, { count: plain.count + 1 })
    const id = Math.max(0, ...owned.map((o) => o.id)) + 1
    setOwned((l) => [...l, { id, kind, cells: node ? node.cells : FOOTPRINTS.find((f) => f.id === '2x2')!.cells, count: 1, shape: 'normal', traits: [] }])
    if (!node) setSelected(id)
  }
  /** Moves one spare module from the save into this machine's list. */
  const takeSpare = (sp: Owned) => {
    const id = Math.max(0, ...owned.map((o) => o.id)) + 1
    setOwned((l) => [...l, { ...sp, id, count: 1 }])
    setSpares(spares.flatMap((x) => (x !== sp ? [x] : x.count > 1 ? [{ ...x, count: x.count - 1 }] : [])))
  }

  return (
    <div className="mod">
      <h2 className="visually-hidden">Modules</h2>
      <p className="page-lead">
        {view === 'shop'
          ? 'Rank your machines and give each a goal. One plan then shares all your modules, spares included, across the shop.'
          : 'Pick a machine and add the modules you own. You get the best way to lay them out, and what each upgrade still needs.'}
      </p>

      <div className="mod-seg mod-view" role="group" aria-label="View">
        <button type="button" className="chip" aria-pressed={view === 'one'} onClick={() => setView('one')}>One machine</button>
        <button type="button" className="chip" aria-pressed={view === 'shop'} onClick={() => setView('shop')}>Whole shop</button>
      </div>
      {view === 'shop' ? (
        <section className="win" aria-labelledby="shop-h">
          <h3 className="win-title" id="shop-h">Whole shop</h3>
          <div className="win-body"><ShopView /></div>
        </section>
      ) : (<>
      <nav className="mod-machines" aria-label="Machine">
        {MACHINES.map((x) => (
          <button key={x.id} type="button" className="chip mod-machine" aria-pressed={x.id === m.id} style={swatch(x.name)} onClick={() => setMachineId(x.id)}>
            {x.name}
          </button>
        ))}
      </nav>

      <div className="mod-work">
        <section className="win mod-plan" aria-labelledby="mod-plan-h" style={swatch(m.name)}>
          <h3 className="win-title mod-title" id="mod-plan-h">
            <span><span className="mod-title-dot" aria-hidden="true" />Your modules</span>
            <span className="win-meta">{count} owned</span>
          </h3>
          <div className="win-body">
            {spares.length > 0 && (
              <>
                <p className="mod-step">From your save: spare modules, tap to put one in this machine</p>
                <ul className="mod-tray" aria-label="Spare modules from your save">
                  {spares.map((sp, i) => (
                    <li key={i}>
                      <button type="button" className="mod-tile" style={{ '--c': typeColor(sp.kind, sp.stats) } as CSSProperties} onClick={() => takeSpare(sp)} aria-label={`Put a spare ${nameOf(sp)} in this machine`}>
                        <span className="mod-tile-name">{nameOf(sp)}</span>
                        <span className="mod-tile-stats">{sp.stats ? KEYS.filter((k) => sp.stats![k]).map((k) => `${signed(sp.stats![k])}${k.toUpperCase()}`).join(' ') : ''}</span>
                        {sp.count > 1 && <b className="mod-tile-have">{sp.count}</b>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="mod-step">1. Tap what you own to add it</p>
            <ul className="mod-tray" aria-label="Add a module or node">
              {[...MODULES.map((x) => x.id), ...NODES.map((n) => n.id)].map((kind) => {
                const mod = moduleById(kind)
                const have = owned.filter((o) => o.kind === kind).reduce((n, o) => n + o.count, 0)
                return (
                  <li key={kind}>
                    <button type="button" className="mod-tile" style={{ '--c': typeColor(kind) } as CSSProperties} onClick={() => add(kind)} aria-label={`Add ${KIND_NAME(kind)}`}>
                      <span className="mod-tile-name">{KIND_NAME(kind).replace('Neural Core', 'Neural')}</span>
                      <span className="mod-tile-stats">{mod ? KEYS.filter((k) => mod.stats[k]).map((k) => `${signed(mod.stats[k])}${k.toUpperCase()}`).join(' ') || '0' : `${NODES.find((n) => n.id === kind)!.cells.length} cell${kind === 'node-medium' ? 's' : ''}`}</span>
                      {have > 0 && <b className="mod-tile-have">{have}</b>}
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="mod-step">2. Tap a module to set its shape and traits</p>
            {owned.length === 0 ? (
              <p className="mod-empty"><b>No modules added yet.</b> Tap one above, or use Load my save at the top: it reads the modules already in your machines, with their exact shapes, stats and traits.</p>
            ) : (
              <ul className="mod-slots">
                {owned.map((s) => {
                  const node = isNode(s.kind)
                  const name = nameOf(s)
                  const color = typeColor(s.kind, s.stats)
                  const open = selected === s.id
                  const fp = FOOTPRINTS.find((f) => JSON.stringify(f.cells) === JSON.stringify(s.cells))?.id
                  const traitNames = s.traits.map((t) => TRAITS.find((x) => x.id === t)?.name).join(', ')
                  return (
                    <li key={s.id} className={`mod-slot ${open ? 'is-open' : ''}`} style={{ '--c': color } as CSSProperties}>
                      <div className="mod-slot-head">
                        <button type="button" className="mod-slot-pick" aria-expanded={open} onClick={() => setSelected(open ? null : s.id)}>
                          <Mini cells={s.cells} color={color} />
                          <span className="mod-slot-name">{name}</span>
                          <span className="mod-chips">
                            {!node && <StatChips s={baseStats(toPiece(s))} />}
                            {traitNames && <span className="mod-slot-traits">{traitNames}</span>}
                            {leftOut[s.id] ? <span className="sticker tone-warn">{leftOut[s.id]} left out</span> : null}
                          </span>
                        </button>
                        <span className="mod-stepper">
                          <button type="button" aria-label={`One fewer ${name}`} onClick={() => (s.count > 1 ? edit(s.id, { count: s.count - 1 }) : setOwned((l) => l.filter((x) => x.id !== s.id)))}>−</button>
                          <span aria-live="polite">{s.count}</span>
                          <button type="button" aria-label={`One more ${name}`} onClick={() => edit(s.id, { count: s.count + 1 })}>+</button>
                        </span>
                        <button type="button" className="mod-x" aria-label={`Remove ${name}`} onClick={() => setOwned((l) => l.filter((x) => x.id !== s.id))}>
                          <X />
                        </button>
                      </div>
                      {leftOut[s.id] ? (
                        <p className="mod-left">
                          {leftFits.has(s.id) ? whyLeft(baseStats(toPiece(s))) : 'No room left in the bay for it.'}{' '}
                          {leftFits.has(s.id) && <button type="button" onClick={() => edit(s.id, { keep: true })}>Use it anyway</button>}
                        </p>
                      ) : s.keep ? (
                        <p className="mod-left">
                          Kept in even if it lowers the result. <button type="button" onClick={() => edit(s.id, { keep: false })}>Let the search decide</button>
                        </p>
                      ) : null}
                      {open && (
                        <div className="mod-slot-edit">
                          {s.stats && <p className="mod-fine">Shape, stats and traits come from your save, so they can't be changed here.</p>}
                          {!node && !s.stats && (
                            <div className="mod-field">
                              <span>Shape</span>
                              <div className="mod-shapes" role="group" aria-label="Shape">
                                {FOOTPRINTS.map((f) => (
                                  <button key={f.id} type="button" style={{ '--chip': color } as CSSProperties} aria-pressed={fp === f.id} aria-label={f.name} title={f.name} onClick={() => edit(s.id, { cells: f.cells, shape: strengthFor(s.kind, f.cells.length) })}>
                                    <Mini cells={f.cells} color={fp === f.id ? 'var(--ink)' : color} />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {!node && !s.stats && (
                            <div className="mod-field">
                              <span>Strength</span>
                              <div className="mod-seg" role="group" aria-label="Strength">
                                {SHAPES.map((x) => (
                                  <button key={x.id} type="button" className="chip" aria-pressed={s.shape === x.id} title={x.text} onClick={() => edit(s.id, { shape: x.id })}>
                                    {Math.round(x.mult * 100)}%
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          <div className="mod-field">
                            <span>Traits (up to 2)</span>
                            {!s.stats && <div className="mod-traits" role="group" aria-label="Traits">
                              {TRAITS.filter((t) => (t.id === 'support-node') === node).map((t) => {
                                const on = s.traits.includes(t.id)
                                return (
                                  <button key={t.id} type="button" className="chip" aria-pressed={on} title={t.text} disabled={!on && s.traits.length >= 2} onClick={() => toggleTrait(s, t.id)}>
                                    {t.name}
                                  </button>
                                )
                              })}
                            </div>}
                            {s.traits.map((t) => <p key={t} className="mod-fine">{TRAITS.find((x) => x.id === t)?.name}: {TRAITS.find((x) => x.id === t)?.text}</p>)}
                          </div>
                        </div>
                      )}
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
            <span className="win-meta">{layout.placed.length ? `${layout.placed.length} placed` : 'nothing placed'}</span>
          </h3>
          <div className="win-body">
            <div className="mod-goal" role="group" aria-label="Make the most of">
              <span>Make the most of</span>
              {KEYS.filter((k) => m.weight[k] > 0).map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={goal === k} onClick={() => setGoals({ ...goals, [m.id]: k })} style={{ '--chip': TYPE_COLOR[k], '--chip-ink': 'var(--ink)' } as CSSProperties}>
                  {STAT[k]}
                </button>
              ))}
            </div>
            {!evaporator && (
              <div className="mod-seg" role="group" aria-label="Bay size">
                <span>Bay size</span>
                {([1, 2, 3] as const).map((st) => (
                  <button key={st} type="button" className="chip" aria-pressed={stage === st} onClick={() => setStage(st)}>
                    {[26, 31, 35][st - 1]} cells
                  </button>
                ))}
              </div>
            )}
            <div className="mod-bay-wrap">
              <BayGrid mask={mask} layout={layout} />
              {layout.placed.length === 0 && (
                <p className="mod-bay-empty">
                  {owned.length === 0 ? 'Nothing to place yet: add the modules you own and the best layout appears here.' : 'Nothing worth placing: each module you added would lower the result.'}
                  {spares.length > 0 && (
                    <button type="button" className="primary mod-bay-shop" onClick={() => setView('shop')}>
                      Plan your {spares.reduce((n, s) => n + s.count, 0)} spare modules across the whole shop
                    </button>
                  )}
                </p>
              )}
            </div>
            {layout.left.length > 0 && (
              <p className="mod-note mod-leftout">
                Left out:{' '}
                {Object.entries(leftOut)
                  .map(([id, n]) => {
                    const o = owned.find((x) => String(x.id) === id)
                    return `${n} × ${o ? nameOf(o) : '?'} (${leftFits.has(Number(id)) ? 'costs more than it adds' : 'no room left'})`
                  })
                  .join(', ')}
                .
              </p>
            )}
            <dl className="mod-totals">
              {KEYS.map((k) => (
                <div key={k} className={`mod-total ${m.weight[k] === 0 ? 'is-off' : ''}`}>
                  <dt>{STAT[k]}</dt>
                  <dd>
                    <b className={total[k] > 0 ? 'tone-up' : total[k] < 0 ? 'tone-down' : ''}>{signed(total[k])}%</b>
                    {m.weight[k] !== 1 && m.weight[k] !== 0 && <small>{signed(round(eff[k]))}% counts</small>}
                    {layout.current && layout.current[k] !== total[k] && <small>now {signed(layout.current[k])}%</small>}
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
            {layout.current && KEYS.every((k) => layout.current![k] === total[k]) && (
              <p className="mod-note">This is the layout already in your machine: nothing better was found.</p>
            )}
            <details className="mod-how">
              <summary>How this is worked out</summary>
              {layout.current && !KEYS.every((k) => layout.current![k] === total[k]) && (
                <p className="mod-fine">This is not the layout in your machine now: each "now" figure is what it has today.</p>
              )}
              <p className="mod-fine">
                Nodes do nothing alone: they lift Receiver modules they touch, and a Support Node takes 20% of its neighbours. Top and Side Mount modules go on the top and left edges.
              </p>
            </details>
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
          <details className="mod-how">
            <summary>How this is worked out</summary>
            <p className="mod-fine">
              Amounts are module % before the machine's weighting, as the guides give them. "To go" counts plain modules you can
              buy on top of the layout above; side effects (Refinement costs Efficiency) are not counted.
            </p>
          </details>
          {m.note && <p className="mod-note">{m.note}</p>}
          <Sources keys={m.sources} />
        </div>
      </section>
      </>)}

      <details className="disclosure">
        <summary>Module guide: stats, where to buy, traits</summary>
        <div>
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
      </details>
    </div>
  )
}
