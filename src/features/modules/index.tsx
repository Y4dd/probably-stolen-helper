import { useMemo, useState, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import { SHOP_KEY, type Shop } from '../../lib/save/apply'
import { machineColor } from '../energy/meter'
import { ACHIEVEMENT, BAY, FOOTPRINTS, MACHINES, MODULES, NODES, SHAPES, SOURCES, TRAIT_NOTES, TRAITS, TYPE_COLOR, type Machine, type SourceKey, type Stats, type Target, type Trait } from './data'
import { bestFor, effective, moduleById, powerUse, reached } from './calc'
import { baseStats, bayMask, bestLayout, type Goal } from './layout'
import { BayGrid, BayKey, Mini } from './parts'
import { KEYS, KIND_NAME, nameOf, signed, STAT, strengthFor, toPiece, typeColor, isNode, type Owned } from './helpers'
import ShopView from './shop'
import './modules.css'

// Suggestions use modules a player can buy; cores and corrupted ones are listed in the guide only.
const POOL = MODULES.filter((m) => m.value <= 125 && m.id !== 'corrupted' && !m.unverified)
const round = (n: number) => Math.round(n * 10) / 10
const tone = (n: number) => (n > 0 ? 'tone-ok' : n < 0 ? 'tone-danger' : '')
const cut = (n: number, need: number) => `${Math.max(0, Math.min(100, (n / need) * 100))}%`
const short = (s: Stats) => KEYS.filter((k) => s[k]).map((k) => `${signed(s[k])}${k.toUpperCase()}`).join(' ')

function Sources({ keys }: { keys: SourceKey[] }) {
  return (
    <p className="fine mod-src">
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

/** A module's stats as signed figures: green adds, red costs. The sign and letter carry it without the colour. */
function StatList({ s }: { s: Stats }) {
  if (KEYS.every((k) => s[k] === 0)) return <span>no stats</span>
  return (
    <>
      {KEYS.filter((k) => s[k] !== 0).map((k) => (
        <b key={k} className={s[k] > 0 ? 'mod-up' : 'mod-down'}>{signed(s[k])} {k.toUpperCase()}</b>
      ))}
    </>
  )
}

/** A threshold still to reach: how far along, how much is missing, and what would close the gap. */
function TargetRow({ t, total }: { t: Target; total: Stats }) {
  const now = total[t.stat]
  const best = bestFor(total, t, POOL).slice(0, 2)
  return (
    <li className="mod-target">
      <span className="mod-target-mark" aria-hidden="true" />
      <span className="mod-target-name">
        {t.label}
        {t.unverified && <span className="sticker tone-unverified">unverified</span>}
      </span>
      <span className="mod-target-need"><b>{t.need}</b> {STAT[t.stat]}</span>
      <div className="mod-target-gap">
        <div className="meter tone-warn" style={{ '--value': cut(now, t.need) } as CSSProperties} aria-hidden="true"><span /></div>
        <p className="fine">
          <b>{signed(t.need - now)} to go</b>
          {best.length > 0 && ': '}
          {best.map((b, i) => (
            <span key={b.module.id}>
              {i > 0 && ' or '}
              {b.count} {b.module.name}
            </span>
          ))}
        </p>
      </div>
    </li>
  )
}

export default function Modules() {
  const [machineId, setMachineId] = useLocalStorage<string>('modules:machine', MACHINES[0].id)
  const [all, setAll] = useLocalStorage<Record<string, Owned[]>>('modules:owned', {})
  const [stages, setStages] = useLocalStorage<Record<string, 1 | 2 | 3>>('modules:stages', {})
  const [spares, setSpares] = useLocalStorage<Owned[]>('modules:spares', [])
  const [selected, setSelected] = useState<number | null>(null)
  const [cleared, setCleared] = useState<{ id: string; list: Owned[] } | null>(null) // Clear all, kept for its Undo
  const [view, setView] = useLocalStorage<'one' | 'shop'>('modules:view', 'shop') // one default: the whole shop, loaded or not
  const [goals, setGoals] = useLocalStorage<Record<string, Goal>>('modules:goal', {})
  const [save] = useLocalStorage<Shop | null>(SHOP_KEY, null)
  const loaded = !!save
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
  const countIn = (id: string) => (Array.isArray(all[id]) ? all[id].reduce((n, s) => n + s.count, 0) : 0)
  const spareCount = spares.reduce((n, s) => n + s.count, 0)
  const targets = [...m.targets, { label: ACHIEVEMENT.label, stat: 'q' as const, need: ACHIEVEMENT.need }]
  const done = targets.filter((t) => reached(total, t))
  const todo = targets.filter((t) => !reached(total, t))
  const leftOut = layout.left.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.piece.id]: (acc[l.piece.id] ?? 0) + 1 }), {})
  const leftFits = new Set(layout.left.filter((l) => l.fits).map((l) => l.piece.id))
  const same = layout.current && KEYS.every((k) => layout.current![k] === total[k])
  const leftNote = Object.entries(leftOut)
    .map(([id, n]) => {
      const o = owned.find((x) => String(x.id) === id)
      return `${n} × ${o ? nameOf(o) : '?'} (${leftFits.has(Number(id)) ? 'costs more than it adds' : 'no room left'})`
    })
    .join(', ')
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

  const switcher = (
    <div className="seg" role="group" aria-label="Plan for">
      <button type="button" aria-pressed={view === 'one'} onClick={() => setView('one')}>One machine</button>
      <button type="button" aria-pressed={view === 'shop'} onClick={() => setView('shop')}>Whole shop</button>
    </div>
  )

  return (
    <div className="mod stack">
      <h2 className="visually-hidden">Modules</h2>
      {view === 'shop' ? (
        <ShopView switcher={switcher} onOne={() => setView('one')} />
      ) : (
        <>
          <div className="page-bar">
            {switcher}
            <p className="page-bar-meta">
              {m.name}: {count} module{count === 1 ? '' : 's'}
            </p>
          </div>
          <div className="mod-bar">
            <nav className="mod-chipnav scroll-row" aria-label="Machine">
              {MACHINES.map((x) => (
                <button key={x.id} type="button" className="chip" aria-pressed={x.id === m.id} style={{ '--chip': machineColor(x.name), '--chip-ink': 'var(--ink)' } as CSSProperties} onClick={() => setMachineId(x.id)}>
                  {x.name}
                  {countIn(x.id) > 0 && <b className="mod-chip-n"><span className="visually-hidden">, </span>{countIn(x.id)}<span className="visually-hidden"> module{countIn(x.id) === 1 ? '' : 's'}</span></b>}
                </button>
              ))}
            </nav>
          </div>
          {/* the answer (best layout, what it reaches) on the left; the modules that feed it beside it. Under 960px the
              main column dissolves (display: contents) so a machine with no modules shows "Your modules" first. */}
          <div className={`split mod-one ${owned.length === 0 ? 'is-bare' : ''}`}>
            <div className="mod-main stack">
              <section className="win mod-result" aria-labelledby="mod-result-h">
                <h3 className="win-title" id="mod-result-h">
                  Best layout
                  <span className="win-meta">
                    <b className={tone(total[goal])}>{signed(total[goal])}%</b> {STAT[goal]}
                  </span>
                </h3>
                <div className="win-body">
                  <div className="mod-ctl">
                    <span className="label" id="mod-goal-l">Goal</span>
                    <div className="seg" role="group" aria-labelledby="mod-goal-l">
                      {KEYS.filter((k) => m.weight[k] > 0).map((k) => (
                        <button key={k} type="button" aria-pressed={goal === k} onClick={() => setGoals({ ...goals, [m.id]: k })} style={{ '--chip': TYPE_COLOR[k], '--chip-ink': 'var(--ink)' } as CSSProperties}>
                          <i className="mod-dot" aria-hidden="true" />
                          {STAT[k]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mod-layout">
                    <div className="mod-layout-bay">
                      <div className="mod-bay-wrap">
                        <BayGrid mask={mask} layout={layout} />
                        {layout.placed.length === 0 && (
                          <div className="mod-bay-empty">
                            <p>{owned.length === 0 ? 'Add the modules you own and the best layout appears here.' : 'Nothing worth placing: each module you added would lower the result.'}</p>
                            {spares.length > 0 && (
                              <button type="button" className="primary" onClick={() => setView('shop')}>
                                Plan my {spareCount} spare{spareCount === 1 ? '' : 's'} across the shop
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="mod-under">
                        <p className="fine mod-placed" title={leftNote || undefined}>
                          <b>{layout.placed.length} placed</b>
                          {layout.left.length > 0 && <>, <span className="mod-warn">{layout.left.length} left out</span></>}
                        </p>
                        {!evaporator && (
                          <div className="mod-size">
                            <span className="label" id="mod-size-l">Bay cells</span>
                            <div className="seg" role="group" aria-labelledby="mod-size-l">
                              {([1, 2, 3] as const).map((st) => (
                                <button key={st} type="button" aria-pressed={stage === st} aria-label={`${[26, 31, 35][st - 1]} cells`} onClick={() => setStage(st)}>
                                  {[26, 31, 35][st - 1]}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <BayKey layout={layout} />
                      {same && <p className="fine mod-leftnote">This is the layout already in your machine: nothing better was found.</p>}
                    </div>
                    <div className="mod-layout-sum">
                      <dl className="mod-totals">
                        {KEYS.map((k) => (
                          <div key={k} className={m.weight[k] === 0 ? 'is-off' : ''}>
                            <dt><i className="mod-dot" style={{ '--chip': TYPE_COLOR[k] } as CSSProperties} aria-hidden="true" />{STAT[k]}</dt>
                            <dd className={`mod-fig ${m.weight[k] === 0 ? '' : total[k] > 0 ? 'mod-up' : total[k] < 0 ? 'mod-down' : ''}`}>{signed(total[k])}%</dd>
                            <dd className="fine">
                              {m.weight[k] !== 1 && m.weight[k] !== 0 && <>{signed(round(eff[k]))}% counts. </>}
                              {layout.current && layout.current[k] !== total[k] && <>Now {signed(layout.current[k])}%. </>}
                              {m.does[k]}
                            </dd>
                          </div>
                        ))}
                        <div>
                          <dt>Power</dt>
                          <dd className={`mod-fig ${power < m.power ? 'mod-up' : power > m.power ? 'mod-down' : ''}`}>{power} kJ</dd>
                          <dd className="fine">a night. {m.power} kJ without modules.</dd>
                        </div>
                      </dl>
                      <details className="fold mod-how">
                        <summary>How this is worked out</summary>
                        {layout.current && !same && (
                          <p className="fine">This is not the layout in your machine now: each "now" figure is what it has today.</p>
                        )}
                        <p className="fine">
                          Nodes do nothing alone: they lift Receiver modules they touch, and a Support Node takes 20% of its neighbours. Top and Side Mount modules go on the top and left edges.
                        </p>
                      </details>
                    </div>
                  </div>
                </div>
              </section>

              <section className="win mod-goals" aria-labelledby="mod-goals-h">
                <h3 className="win-title" id="mod-goals-h">
                  <span>What you need <span className="visually-hidden">on the {m.name}</span></span>
                  <span className="win-meta"><b className={todo.length === 0 ? 'tone-ok' : 'tone-warn'}>{done.length}</b> of {targets.length} reached</span>
                </h3>
                <div className="win-body is-flush">
                  <ul className="mod-targets">
                    {done.length > 0 && (
                      <li className="mod-target is-done">
                        {/* what is already reached folds to one line, so the gaps still open stay in view; short lists start open */}
                        <details key={m.id} open={targets.length <= 4 || undefined}>
                          <summary>
                            <span className="mod-target-mark" aria-hidden="true"><Icon name="check" size={14} /></span>
                            <span className="mod-target-name">{done.length} reached</span>
                            <span className="fine">{done[done.length - 1].label}{done.length > 1 && ` and ${done.length - 1} more`}</span>
                            <Icon name="chevron" size={14} />
                          </summary>
                          <ul>
                            {done.map((t) => (
                              <li key={t.label}>
                                <span>{t.label}{t.unverified && <span className="sticker tone-unverified">unverified</span>}</span>
                                <span className="fine"><b>{t.need}</b> {STAT[t.stat]}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    )}
                    {todo.map((t) => <TargetRow key={t.label} t={t} total={total} />)}
                  </ul>
                  <div className="mod-goals-foot">
                    {m.targets.length === 0 && <p className="fine">No upgrade thresholds are known for the {m.name}; more Performance or Quality simply helps.</p>}
                    {m.note && <p className="fine mod-note">{m.note}</p>}
                    <details className="fold mod-how">
                      <summary>How this is worked out, sources</summary>
                      <p className="fine">
                        Amounts are module % before the machine's weighting, as the guides give them. "To go" counts plain modules you can
                        buy on top of the layout above; side effects (Refinement costs Efficiency) are not counted.
                      </p>
                      <Sources keys={m.sources} />
                    </details>
                  </div>
                </div>
              </section>
            </div>
            <section className="win mod-plan" aria-labelledby="mod-plan-h">
              <h3 className="win-title" id="mod-plan-h">
                Your modules
                {spares.length > 0 && <span className="win-meta">{spareCount} spare{spareCount === 1 ? '' : 's'} to use</span>}
              </h3>
              <div className="win-body scroll-pane">
                {spares.length > 0 && (
                  <>
                    <p className="mod-head"><span className="label">Spares from your save</span> <span className="fine">tap to put one in</span></p>
                    <ul className="mod-tray" aria-label="Spare modules from your save">
                      {spares.map((sp, i) => (
                        <li key={i}>
                          <button type="button" className="mod-tile" style={{ '--c': typeColor(sp.kind, sp.stats) } as CSSProperties} onClick={() => takeSpare(sp)} aria-label={`Put a spare ${nameOf(sp)} in this machine`}>
                            <span className="mod-tile-name">{nameOf(sp).replace(/ Module$/, '')}</span>
                            <span className="mod-tile-stats">{sp.stats ? short(sp.stats) : ''}</span>
                            {sp.count > 1 && <b className="mod-tile-have">{sp.count}</b>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mod-head"><span className="label">Add what you own</span></p>
                <ul className="mod-tray" aria-label="Add a module or node">
                  {[...MODULES.map((x) => x.id), ...NODES.map((n) => n.id)].map((kind) => {
                    const mod = moduleById(kind)
                    const have = owned.filter((o) => o.kind === kind).reduce((n, o) => n + o.count, 0)
                    return (
                      <li key={kind}>
                        <button type="button" className="mod-tile" style={{ '--c': typeColor(kind) } as CSSProperties} onClick={() => add(kind)} aria-label={`Add ${KIND_NAME(kind)}`}>
                          <span className="mod-tile-name">{KIND_NAME(kind).replace('Neural Core', 'Neural')}</span>
                          <span className="mod-tile-stats">{mod ? short(mod.stats) || '0' : `${NODES.find((n) => n.id === kind)!.cells.length} cell${kind === 'node-medium' ? 's' : ''}`}</span>
                          {/* keyed on the count so the badge pops each time one is added */}
                          {have > 0 && <b key={have} className="mod-tile-have">{have}</b>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="mod-head">
                  <span><span className="label">In this machine</span>{owned.length > 0 && <span className="fine mod-hint"> tap one for shape and traits</span>}</span>
                  {owned.length > 0 && <button type="button" className="quiet mod-clear" onClick={() => { setCleared({ id: m.id, list: owned }); setOwned(() => []); setTimeout(() => document.querySelector<HTMLButtonElement>('.mod-undo button')?.focus()) }}>Clear all</button>}
                </p>
                <p className="undo-line mod-undo" role="status">
                  {cleared?.id === m.id && owned.length === 0 && (
                    <>
                      Cleared {cleared.list.reduce((n, s) => n + s.count, 0)} modules.{' '}
                      <button type="button" className="link" onClick={() => { setOwned(() => cleared.list); setCleared(null) }}>Undo</button>
                    </>
                  )}
                </p>
                {owned.length === 0 ? (
                  <div className="empty is-dashed mod-none">
                    <p>No modules added yet</p>
                    {loaded ? (
                      <p className="muted">Your save has none in the {m.name}. Tap a module above to try one.</p>
                    ) : (
                      <>
                        <p className="muted">Tap one above, or load your save: it reads the modules already in your machines, with their exact shapes, stats and traits.</p>
                        <div className="empty-actions">
                          <button type="button" onClick={openSaveLoader}>Load my save</button>
                        </div>
                      </>
                    )}
                  </div>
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
                        <li key={s.id} className={`mod-slot ${open ? 'is-open' : ''}`}>
                          <div className="mod-slot-head">
                            <button type="button" className="mod-slot-pick" aria-expanded={open} title="Shape and traits" onClick={() => setSelected(open ? null : s.id)}>
                              <Icon name="chevron" size={14} />
                              <span className="mod-slot-glyph"><Mini cells={s.cells} color={color} /></span>
                              <span className="mod-slot-text">
                                <span className="mod-slot-name">{name}</span>
                                {(!node || traitNames || leftOut[s.id]) && (
                                  <span className="mod-slot-facts fine">
                                    {!node && <StatList s={baseStats(toPiece(s))} />}
                                    {traitNames && <span>{traitNames}</span>}
                                    {leftOut[s.id] ? <span className="sticker tone-warn">{leftOut[s.id]} left out</span> : null}
                                  </span>
                                )}
                              </span>
                            </button>
                            <div className="stepper" role="group" aria-label={`${name}, how many`}>
                              <button type="button" className="icon quiet" aria-label={`One fewer ${name}`} onClick={() => (s.count > 1 ? edit(s.id, { count: s.count - 1 }) : setOwned((l) => l.filter((x) => x.id !== s.id)))}>
                                <Icon name="minus" size={16} />
                              </button>
                              <b aria-live="polite">{s.count}</b>
                              <button type="button" className="icon quiet" aria-label={`One more ${name}`} onClick={() => edit(s.id, { count: s.count + 1 })}>
                                <Icon name="plus" size={16} />
                              </button>
                            </div>
                            <button type="button" className="icon quiet mod-x" aria-label={`Remove ${name}`} onClick={() => setOwned((l) => l.filter((x) => x.id !== s.id))}>
                              <Icon name="close" size={16} />
                            </button>
                          </div>
                          {leftOut[s.id] ? (
                            <p className="fine mod-left">
                              {leftFits.has(s.id) ? whyLeft(baseStats(toPiece(s))) : 'No room left in the bay for it.'}{' '}
                              {leftFits.has(s.id) && <button type="button" onClick={() => edit(s.id, { keep: true })}>Use it anyway</button>}
                            </p>
                          ) : s.keep ? (
                            <p className="fine mod-left">
                              Kept in even if it lowers the result. <button type="button" onClick={() => edit(s.id, { keep: false })}>Let the search decide</button>
                            </p>
                          ) : null}
                          {open && (
                            <div className="mod-slot-edit">
                              {s.stats && <p className="fine">Shape, stats and traits come from your save, so they can't be changed here.</p>}
                              {!node && !s.stats && (
                                <div className="field">
                                  <span>Shape</span>
                                  <div className="mod-shapes" role="group" aria-label="Shape">
                                    {FOOTPRINTS.filter((f) => f.id !== '4j').map((f) => ( // the optimizer tries flips, so '4, L' covers it
                                      <button key={f.id} type="button" style={{ '--chip': color, '--chip-ink': 'var(--ink)' } as CSSProperties} aria-pressed={fp === f.id} aria-label={f.name} title={f.name} onClick={() => edit(s.id, { cells: f.cells, shape: strengthFor(s.kind, f.cells.length) })}>
                                        <Mini cells={f.cells} color={fp === f.id ? 'var(--ink)' : color} />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {!node && !s.stats && (
                                <div className="field">
                                  <span>Strength</span>
                                  <div className="seg" role="group" aria-label="Strength">
                                    {SHAPES.map((x) => (
                                      <button key={x.id} type="button" aria-pressed={s.shape === x.id} title={x.text} onClick={() => edit(s.id, { shape: x.id })}>
                                        {Math.round(x.mult * 100)}%
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <div className="field">
                                <span>Traits (up to 2)</span>
                                {!s.stats && (
                                  <div className="mod-traits" role="group" aria-label="Traits">
                                    {TRAITS.filter((t) => (t.id === 'support-node') === node).map((t) => {
                                      const on = s.traits.includes(t.id)
                                      return (
                                        <button key={t.id} type="button" className="chip no-strike" aria-pressed={on} title={t.text} disabled={!on && s.traits.length >= 2} onClick={() => toggleTrait(s, t.id)}>
                                          {t.name}
                                        </button>
                                      )
                                    })}
                                  </div>
                                )}
                                {s.traits.length === 0 && s.stats && <p className="fine">None.</p>}
                                {s.traits.map((t) => <p key={t} className="fine"><b>{TRAITS.find((x) => x.id === t)?.name}:</b> {TRAITS.find((x) => x.id === t)?.text}</p>)}
                              </div>
                              {/* phones: the row has no room for a remove button, so it lives here */}
                              <button type="button" className="danger mod-remove" onClick={() => setOwned((l) => l.filter((x) => x.id !== s.id))}>Remove {name}</button>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </section>

          </div>
        </>
      )}

      <details className={`disclosure ${view === 'shop' ? 'has-action-bar' : ''}`}>
        <summary>Module guide: stats, where to buy, traits</summary>
        <div>
          <div className="table-wrap">
            <table className="mod-table">
              <thead>
                <tr>
                  <th scope="col">Module</th>
                  <th scope="col">P</th>
                  <th scope="col">E</th>
                  <th scope="col">Q</th>
                  <th scope="col">Value</th>
                  <th scope="col">Where to get</th>
                </tr>
              </thead>
              <tbody>
                {MODULES.map((x) => (
                  <tr key={x.id}>
                    <th scope="row">
                      <i className="mod-dot" style={{ '--chip': typeColor(x.id) } as CSSProperties} aria-hidden="true" />
                      {x.name}
                      {x.unverified && <span className="sticker tone-unverified" title={x.note}>unverified</span>}
                    </th>
                    {KEYS.map((k) => (
                      <td key={k} className={x.stats[k] > 0 ? 'mod-up' : x.stats[k] < 0 ? 'mod-down' : 'muted'}>{x.stats[k] ? signed(x.stats[k]) : '–'}</td>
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
              <p className="fine">{BAY.text} {BAY.evaporator}</p>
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
              <p className="fine">{TRAIT_NOTES} Shapes: {SHAPES.slice(1).map((s) => `${s.name}: ${s.text}`).join(' ')}</p>
            </div>
          </div>
          <Sources keys={['allthings', 'psgModules', 'psGuide', 'gamertw', 'gamesgg', 'psWiki']} />
        </div>
      </details>
    </div>
  )
}
