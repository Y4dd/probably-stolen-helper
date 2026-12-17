import { type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { machineColor } from '../energy/meter'
import { ACHIEVEMENT, BAY, MACHINES, MODULES, SHAPES, SOURCES, TRAIT_NOTES, TRAITS, type Machine, type SourceKey, type Stats, type Target, type Trait } from './data'
import { bestFor, effective, moduleById, powerUse, reached, slotStats, totals, type Slot } from './calc'
import './modules.css'

const STAT = { p: 'Performance', e: 'Efficiency', q: 'Quality' } as const
const KEYS = ['p', 'e', 'q'] as const
// Suggestions use modules a player can buy; cores and corrupted ones are listed in the guide only.
const POOL = MODULES.filter((m) => m.value <= 125 && m.id !== 'corrupted' && !m.unverified)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const round = (n: number) => Math.round(n * 10) / 10
const extras = (s: Slot) =>
  [s.shape !== 'normal' && SHAPES.find((x) => x.id === s.shape)?.name, ...s.traits.map((t) => TRAITS.find((x) => x.id === t)?.name)].filter(Boolean).join(', ')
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
  const [all, setAll] = useLocalStorage<Record<string, Slot[]>>('modules:slots', {})
  const m: Machine = MACHINES.find((x) => x.id === machineId) ?? MACHINES[0]
  const slots = Array.isArray(all[m.id]) ? all[m.id] : []
  const setSlots = (f: (s: Slot[]) => Slot[]) => setAll({ ...all, [m.id]: f(slots) })
  const edit = (id: number, patch: Partial<Slot>) => setSlots((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  const total = totals(slots)
  const eff = effective(m, total)
  const power = powerUse(m, total)
  const count = slots.reduce((n, s) => n + s.count, 0)
  const targets = [...m.targets, { label: ACHIEVEMENT.label, stat: 'q' as const, need: ACHIEVEMENT.need }]

  const addModule = (id: string) => {
    if (!id) return
    const same = slots.find((s) => s.module === id && s.shape === 'normal' && s.traits.length === 0)
    if (same) edit(same.id, { count: same.count + 1 })
    else setSlots((s) => [...s, { id: Date.now(), module: id, count: 1, shape: 'normal', traits: [], nodes: 0 }])
  }
  const setTrait = (s: Slot, i: number, v: string) => {
    const traits = [...s.traits]
    if (v) traits[i] = v as Trait
    else traits.splice(i, 1)
    edit(s.id, { traits: [...new Set(traits.filter(Boolean))] })
  }

  return (
    <div className="mod">
      <h2>Modules</h2>
      <p className="mod-intro">Pick a machine, add the modules you have, and see what each upgrade needs.</p>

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
            {m.name}
            <span className="win-meta">{count} module{count === 1 ? '' : 's'}</span>
          </h3>
          <div className="win-body">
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
                <p>{power === m.power ? `${m.power} kJ a night with no change.` : `${m.power} kJ a night without modules.`}</p>
              </div>
            </dl>

            <label className="mod-add">
              <span>Add a module</span>
              <select value="" onChange={(e) => addModule(e.target.value)}>
                <option value="">+ Add a module…</option>
                {MODULES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({KEYS.filter((k) => x.stats[k]).map((k) => `${signed(x.stats[k])} ${k.toUpperCase()}`).join(', ') || 'no stats'})
                  </option>
                ))}
              </select>
            </label>

            {slots.length === 0 ? (
              <p className="mod-empty">No modules yet. Add what is in this machine, or read the targets to see what to buy.</p>
            ) : (
              <ul className="mod-slots">
                {slots.map((s) => {
                  const mod = moduleById(s.module)
                  return (
                    <li key={s.id} className="mod-slot">
                      <div className="mod-slot-head">
                        <span className="mod-slot-name">{mod?.name ?? s.module}</span>
                        <StatChips s={slotStats(s)} />
                        <span className="mod-stepper">
                          <button type="button" aria-label={`One fewer ${mod?.name}`} onClick={() => (s.count > 1 ? edit(s.id, { count: s.count - 1 }) : setSlots((l) => l.filter((x) => x.id !== s.id)))}>−</button>
                          <span aria-live="polite">{s.count}</span>
                          <button type="button" aria-label={`One more ${mod?.name}`} onClick={() => edit(s.id, { count: s.count + 1 })}>+</button>
                        </span>
                        <button type="button" className="mod-x" aria-label={`Remove ${mod?.name}`} onClick={() => setSlots((l) => l.filter((x) => x.id !== s.id))}>
                          <X />
                        </button>
                      </div>
                      <details className="mod-slot-more">
                        <summary>Shape and traits{extras(s) && `: ${extras(s)}`}</summary>
                        <div className="mod-slot-fields">
                          <label>
                            <span>Shape</span>
                            <select value={s.shape} onChange={(e) => edit(s.id, { shape: e.target.value as Slot['shape'] })}>
                              {SHAPES.map((x) => <option key={x.id} value={x.id}>{x.name} ({Math.round(x.mult * 100)}%)</option>)}
                            </select>
                          </label>
                          {[0, 1].map((i) => (
                            <label key={i}>
                              <span>Trait {i + 1}</span>
                              <select value={s.traits[i] ?? ''} onChange={(e) => setTrait(s, i, e.target.value)} disabled={i === 1 && !s.traits[0]}>
                                <option value="">None</option>
                                {TRAITS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                              </select>
                            </label>
                          ))}
                          {s.traits.includes('receiver') && (
                            <label>
                              <span>Nodes touching</span>
                              <input type="number" min={0} max={4} value={s.nodes} onChange={(e) => edit(s.id, { nodes: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })} />
                            </label>
                          )}
                        </div>
                        {s.traits.map((t) => <p key={t} className="mod-fine">{TRAITS.find((x) => x.id === t)?.text}</p>)}
                      </details>
                    </li>
                  )
                })}
              </ul>
            )}
            {slots.length > 0 && (
              <button type="button" className="mod-clear" onClick={() => setSlots(() => [])}>Clear modules</button>
            )}
          </div>
        </section>

        <section className="win mod-goals" aria-labelledby="mod-goals-h">
          <h3 className="win-title" id="mod-goals-h">What you need</h3>
          <div className="win-body">
            {m.targets.length > 0 ? null : (
              <p className="mod-fine">No upgrade thresholds are known for this machine; more Performance or Quality simply helps.</p>
            )}
            <ul className="mod-targets">
              {targets.map((t) => <TargetRow key={t.label} t={t} total={total} />)}
            </ul>
            <p className="mod-fine">
              Amounts are module % before the machine's weighting, as the guides give them. "To go" counts plain modules you can
              buy; side effects (Refinement costs Efficiency) are not counted.
            </p>
            {m.note && <p className="mod-note">{m.note}</p>}
            <Sources keys={m.sources} />
          </div>
        </section>
      </div>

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
