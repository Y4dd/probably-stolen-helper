import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
import { noBreak } from '../../lib/format'
import { openSaveLoader } from '../../lib/save/open'
import { SourceLink } from '../../lib/sources'
import { colorOfPart } from '../../lib/partColor'
import { machineNames } from '../../lib/machineNames'
import { bayPower, powerSplit } from '../../lib/bayPower'
import { usePhone } from '../../lib/useWide'
import type { BayItem } from '../bay/model'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, nightsUntilIntegrity, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import { generatorText, severity, SOON_NIGHTS, simulate, status, statusText, verdict, worstFirst, type Severity, type Status } from './simulate'
import { applyBay, bayDraw, bayTargets, converterCosts, readBay, readPerBloc } from './bay'
import { generatorSeverity, machineColor, nightsFigure, PIPS, pips, sameMachines } from './meter'
import AddMachine, { MachineList, OTHER } from './AddMachine'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
// Warning sticker per severity: filled = happens tonight, outlined = heads-up.
const STICKER = { tonight: 'sticker tone-danger is-filled', soon: 'sticker tone-warn', unknown: 'sticker tone-info', ok: 'sticker tone-ok' } as const
const TONE: Record<Severity, string> = { tonight: 'tone-danger', soon: 'tone-warn', unknown: 'tone-info', ok: 'tone-ok' }
const DEFAULT_CELL = CELL_PRESETS[0].capacity
const NOTCHES = 12 // most nights marked on the generator bar
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
const label = (s: Status) => (s.kind === 'unknown' ? 'Draw unknown' : statusText(s))
/** Battery pips like the game's: solid = left by morning, faded = used up tonight. */
function Battery({ m }: { m: Machine }) {
  const p = pips(m)
  return (
    <span className="energy-battery" aria-hidden="true">
      {Array.from({ length: PIPS }, (_, i) => <i key={i} className={i < p.morning ? 'on' : i < p.now ? 'used' : ''} />)}
    </span>
  )
}

export default function Energy() {
  const [machines, setMachines] = useLocalStorage<Machine[]>('energy:machines', [])
  const [reactor, setReactor] = useLocalStorage('energy:reactor', {
    integrity: REACTOR.startIntegrity.value,
    baseLoss: REACTOR.baseLossPerNight.value,
    upgrades: 0,
  })
  const [nights, setNights] = useState(SOON_NIGHTS) // how many simulated mornings are shown
  // focus: move focus to Undo once it shows (after a remove, the button that was pressed is gone)
  const [undo, setUndo] = useState<{ label: string; machines: Machine[] | null; focus?: boolean } | null>(null)
  const undoBtn = useRef<HTMLButtonElement>(null)
  const [editAll, setEditAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null) // one row being edited
  // Row order frozen while editing so rows don't jump (and lose focus) as numbers change; null = not editing.
  const [frozen, setFrozen] = useState<string[] | null>(null)
  const freeze = (on: boolean) => setFrozen(on ? frozen ?? worstFirst(machines).map((m) => m.id) : null)
  const [focusDraw, setFocusDraw] = useState<{ id: string } | null>(null) // new object per click so the effect re-runs
  // "Add my generator" was pressed this visit; once integrity is typed the card stays open on its own
  const [genAdded, setGenAdded] = useState(false)
  const phone = usePhone()

  useEffect(() => {
    if (focusDraw) document.getElementById(`energy-draw-${focusDraw.id}`)?.focus()
  }, [focusDraw])
  useEffect(() => {
    if (undo?.focus) undoBtn.current?.focus()
  }, [undo])
  useEffect(() => {
    if (!genAdded) return
    const el = document.getElementById('energy-integrity') as HTMLInputElement | null
    el?.focus()
    el?.select()
  }, [genAdded])

  const bayRaw = localStorage.getItem('bay:layout')
  const bayItems = readBay(bayRaw)
  const perBloc = readPerBloc(bayRaw)
  const converters = converterCosts(bayRaw)
  // The bay's own power story (the Bay and Tonight say the same words), shown where Energy's "gets" figures come from.
  const power = bayItems ? bayPower({ items: bayItems as unknown as BayItem[], psu: perBloc > 2 }) : null
  // One name per machine: repeated machines carry the bay tile's number. Stored order, so the k-th row is the k-th tile.
  const names = machineNames(machines, bayItems ?? [])
  const nameOf = (m: Machine) => names.get(m.id) ?? m.name
  // a machine that sits in the bay wears its bay part's colour, so it matches the Machine Bay and Tonight
  const swatch = (name: string) => {
    const part = bayItems?.find((i) => i.name === name && i.catalogId)
    const color = part?.catalogId ? colorOfPart({ name, catalogId: part.catalogId }) : machineColor(name)
    return <span className="swatch" style={{ '--swatch': color } as CSSProperties} aria-hidden="true" />
  }
  const loss = reactorLoss(reactor.baseLoss, reactor.upgrades)

  const add = (value: string) => {
    const p = MACHINE_PRESETS.find((x) => x.name === value)
    const m: Machine = {
      id: crypto.randomUUID(), name: p?.name ?? 'Custom machine',
      capacity: DEFAULT_CELL, charge: DEFAULT_CELL, draw: p?.draw ?? null, received: 0,
    }
    // the first add swaps the empty list for the monitor, so focus would drop to the page: send it to Undo
    setUndo({ label: `Added ${m.name}.`, machines, focus: machines.length === 0 && value !== OTHER })
    setMachines([...machines, m])
    // a machine of your own has no numbers yet: open it, ready for its power use
    if (value === OTHER) {
      if (!editAll) { setOpenId(m.id); setFrozen([...(frozen ?? worstFirst(machines).map((x) => x.id)), m.id]) }
      setFocusDraw({ id: m.id })
    }
  }
  const update = (id: string, patch: Partial<Machine>) =>
    setMachines(machines.map((m) => {
      if (m.id !== id) return m
      const next = { ...m, ...patch, ...('charge' in patch && { measured: true }) } // a typed charge is no longer a guess
      return { ...next, charge: Math.min(next.charge, next.capacity) } // a battery never holds more than its max
    }))
  const remove = (m: Machine) => {
    setUndo({ label: `Removed ${nameOf(m)}.`, machines, focus: true })
    setMachines(machines.filter((x) => x.id !== m.id))
    if (openId === m.id) { setOpenId(null); if (!editAll) freeze(false) }
  }
  const fillFromBay = () => {
    if (!bayItems) return
    const next = applyBay(machines, bayTargets(bayItems, perBloc), DEFAULT_CELL)
    // applyBay gives fresh objects, so compare contents to tell the player when nothing changed
    if (sameMachines(next, machines)) {
      const powered = bayTargets(bayItems).some((t) => bayDraw(t) !== 'skip')
      return setUndo({ label: powered ? 'Already matches your Machine Bay.' : 'No powered machines found in your Machine Bay.', machines: null })
    }
    setUndo({ label: 'Filled in from your Machine Bay.', machines, focus: machines.length === 0 }) // the empty verdict's button goes away
    setMachines(next)
  }
  const toggleAll = () => { setEditAll(!editAll); setOpenId(null); freeze(!editAll) }
  const toggleRow = (m: Machine) => {
    const open = openId !== m.id
    setOpenId(open ? m.id : null)
    if (!editAll) freeze(open)
  }
  // Closing takes the Done button away, so focus goes back to the row's chevron.
  const closeRow = (m: Machine) => {
    toggleRow(m)
    document.getElementById(`energy-open-${m.id}`)?.focus()
  }
  const setDraw = (m: Machine) => {
    if (!editAll && openId !== m.id) toggleRow(m)
    setFocusDraw({ id: m.id })
  }
  // A click on the row's empty space opens it too; buttons, inputs and links keep their own job.
  const rowClick = (e: MouseEvent, m: Machine) => {
    if (editAll || (e.target as HTMLElement).closest('button, input, select, a, label, fieldset')) return
    toggleRow(m)
  }

  const at = (m: Machine) => { const i = frozen?.indexOf(m.id) ?? -1; return i < 0 ? Infinity : i }
  const sorted = frozen ? [...machines].sort((a, b) => at(a) - at(b)) : worstFirst(machines)
  const sim = simulate(sorted, reactor.integrity, loss, nights)
  // the verdict names machines the way the rows do ("Water Purifier 2")
  const v = verdict(sorted.map((m) => ({ ...m, name: nameOf(m) })))
  const empty = machines.length === 0
  const count = (k: Severity) => sorted.filter((m) => severity(status(m)) === k).length

  const storeText = generatorText(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const boomText = generatorText(reactor.integrity, loss, EXPLODE_THRESHOLD)
  // Still the starting values stored on first open (same rule as Tonight): a guess, not the player's generator.
  const genUnset = reactor.integrity === REACTOR.startIntegrity.value && reactor.baseLoss === REACTOR.baseLossPerNight.value && reactor.upgrades === 0
  // Folded to one question until the player says they run one: no guessed nights, bar or table row before that.
  const genShown = !genUnset || genAdded
  const genSev: Severity = genUnset ? 'unknown' : generatorSeverity(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const genWarn = genSev === 'tonight' || genSev === 'soon'
  const boomNights = nightsUntilIntegrity(reactor.integrity, loss, EXPLODE_THRESHOLD)
  const boomSoon = !genUnset && boomNights !== null && boomNights <= SOON_NIGHTS
  const genMax = REACTOR.startIntegrity.value
  const storeLine = storeText === 'already' ? 'The generator no longer powers the store' : `The generator stops powering the store ${storeText}`
  // The generator's own state in words, beside its figure (Tonight's wording for the two shared states).
  const genSay = genUnset ? 'Not checked' : storeText === 'already' ? 'Generator off' : genWarn ? `Store off ${storeText}` : 'Powers the store'
  // One notch on the bar per night of loss: the same integrity steps the night-by-night table shows. A notch right
  // beside the store-off line would read as a second line, so those go.
  const pct = (n: number) => `${Math.min(100, (Math.max(0, n) / genMax) * 100)}%`
  const notches = simulate([], reactor.integrity, loss, NOTCHES).map((n) => n.integrity)
    .filter((n) => n > 0 && n < Math.min(genMax, reactor.integrity) && Math.abs(n - STORE_POWER_THRESHOLD) > 4)

  // The answer. While some draws are unknown, name the worst machine whose draw is known (from the live order, not the
  // order frozen while a row is open, since that is when the player types the missing draw).
  const worst = worstFirst(machines)
  const worstKnown = worst.find((m) => m.draw !== null)
  const unknownCount = count('unknown')
  const knownSay = (m: Machine) => {
    const f = nightsFigure(m)
    return f === '!' ? `${nameOf(m)} runs dry tonight` : f === '∞' ? 'Known machines never run dry' : `${nameOf(m)} runs dry in ${f} nights`
  }
  const head: { sev: Severity | 'empty'; text: string } = v
    ? { sev: v.severity, text: unknownCount > 0 && worstKnown ? knownSay(worstKnown) : v.text }
    : genWarn ? { sev: genSev, text: `${storeLine}.` } : { sev: 'empty', text: 'No machines to check yet' }
  // What it means, in one line: the assumption the nights rest on, else who goes first when the answer doesn't say.
  const caps = new Set(machines.map((m) => m.capacity))
  const fullCount = machines.filter((m) => m.charge === m.capacity && !m.measured).length
  const firstDry = worstKnown && nightsFigure(worstKnown) !== '∞' ? worstKnown : null
  const sub = empty
    ? (bayItems ? null : 'Your save\u2019s Machine Bay fills this in: every powered machine and the kJ its PowerBlocs give.')
    : fullCount === machines.length
      ? `Batteries are assumed full${caps.size === 1 ? ` (${[...caps][0]} kJ)` : ''}: a best case until you set each charge.`
      : fullCount > 0
        ? `${fullCount} of ${machines.length} batteries are still assumed full, so their nights are a best case.`
      : firstDry && !head.text.startsWith(nameOf(firstDry)) ? `${nameOf(firstDry)} is the first to run dry.` : null
  // The verdict's one teal action once machines exist: set the first missing draw.
  const needsDraw = worst.find((m) => m.draw === null)
  const tags = [
    count('tonight') > 0 && <li key="dry" className={STICKER.tonight}>{count('tonight')} run dry tonight</li>,
    count('soon') > 0 && <li key="soon" className={STICKER.soon}>{count('soon')} this week</li>,
    unknownCount > 0 && <li key="unknown" className={STICKER.unknown}>{unknownCount} draw unknown</li>,
    v && genWarn && <li key="store" className={STICKER[genSev]}>Store power off {storeText}</li>,
    boomSoon && <li key="boom" className={`sticker tone-danger${(boomNights ?? 2) <= 1 ? ' is-filled' : ''}`}>Generator explodes {boomText}</li>,
    count('ok') > 0 && <li key="ok" className={STICKER.ok}>{count('ok')} fine</li>,
  ].filter(Boolean).slice(0, 3)

  // How many machines "Use my bay" would add to an empty list: says what the button does before it is pressed.
  const bayCount = empty && bayItems ? bayTargets(bayItems).filter((t) => bayDraw(t) !== 'skip').length : 0
  const bayHelp = bayCount > 0
    ? <>Your bay has {bayCount} powered {plural(bayCount, 'machine')}. This adds {bayCount === 1 ? 'it' : 'them'}, with {perBloc} kJ a night per PowerBloc touching {bayCount === 1 ? 'it' : 'each'}.</>
    : <>Adds each powered machine in your bay, with {perBloc} kJ a night per PowerBloc touching it.</>
  // The generator row of the night table names a state on the night it starts, not on every night after.
  const genNote = (now: number, before: number) =>
    genUnset ? null
      : now <= EXPLODE_THRESHOLD ? (before > EXPLODE_THRESHOLD ? 'exploded' : null)
        : now <= STORE_POWER_THRESHOLD && before > STORE_POWER_THRESHOLD ? 'store off' : null
  const genCell = (n: number) => (!genUnset && n <= STORE_POWER_THRESHOLD ? 'is-empty' : undefined)
  // one undo line; on phones it floats above the tab bar, so the way back is in reach far down the list
  const undoLine = (
    <p className="undo-line is-toast energy-undo" role="status">
      {undo && <>
        {undo.label}
        {undo.machines && <button ref={undoBtn} type="button" className="link" onClick={() => { setMachines(undo.machines ?? machines); setUndo(null) }}>Undo</button>}
      </>}
    </p>
  )
  // The two generator answers: muted "if new" while integrity hasn't been typed, so a guess never reads as a warning.
  const genFact = (text: string, tone: string) =>
    genUnset ? <dd className="energy-ifnew">{text === 'never' ? 'never' : <>{text} <span>if new</span></>}</dd> : <dd className={tone}>{text}</dd>

  return (
    <div className="energy stack">
      <h2 className="visually-hidden">Energy</h2>

      {/* Phone order is DOM order: verdict, monitor, generator, night by night, then ways to charge.
          From 960px: the verdict across the page, the monitor beside the generator and ways to charge, the week full width below. */}
      <section className={`win verdict is-wide ${head.sev === 'empty' ? 'tone-info' : TONE[head.sev]}`} aria-labelledby="energy-q">
        <div className="win-title">
          <span>Will my batteries last the night?</span>
        </div>
        <div className="win-body">
          {/* the answer, with its tags at the end of the same line from 960px */}
          <div className="energy-verdict-head">
            <h3 className="verdict-say" id="energy-q" aria-live="polite">{head.text}</h3>
            {tags.length > 0 && <ul className="verdict-tags" aria-label="Status">{tags}</ul>}
          </div>
          {sub && <p className="verdict-sub">{sub}</p>}
          {empty ? (
            <div className="verdict-actions">
              {bayItems
                ? <button type="button" className="primary" onClick={fillFromBay} aria-describedby="energy-bay-help">Use my bay</button>
                : <button type="button" className="primary" onClick={openSaveLoader}>Load my save</button>}
              {bayItems
                ? <p className="fine" id="energy-bay-help">{bayHelp}</p>
                : <a className="energy-golink" href="#bay">or lay out your Machine Bay</a>}
              {undoLine}
            </div>
          ) : needsDraw && (
            <div className="verdict-actions">
              <button type="button" className="primary" onClick={() => setDraw(needsDraw)} aria-describedby="energy-draw-hint">
                Set power use
              </button>
              <p className="fine" id="energy-draw-hint"><b>{nameOf(needsDraw)}</b> has no power use yet</p>
            </div>
          )}
        </div>
      </section>

      <div className={`split energy-desk${empty ? ' is-empty' : ''}`}>
        <div className="energy-col">
          <section className="win is-open energy-monitor" aria-labelledby="energy-machines">
            <div className="win-title">
              <span id="energy-machines" role="heading" aria-level={3}>Power monitor</span>
              {!empty && (
                <span className="win-meta">
                  <span className="fine">{machines.length} {plural(machines.length, 'machine')}<span className="energy-worst">, worst first</span></span>
                  <button type="button" className="quiet" aria-pressed={editAll} onClick={toggleAll}>Edit all</button>
                </span>
              )}
            </div>
            {empty ? (
              <div className="win-body energy-empty">
                <p className="energy-empty-say"><b>Or add machines one by one</b> <span className="muted">with their power use from the guides.</span></p>
                <MachineList onPick={add} />
                <p className="fine">Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</p>
              </div>
            ) : (
              <div className="win-body">
                <div className="toolbar energy-tools win-sticky">
                  <AddMachine onAdd={add} />
                  {bayItems && <>
                    <button type="button" onClick={fillFromBay} aria-describedby="energy-bay-help">Use my bay again</button>
                    <span id="energy-bay-help" className="visually-hidden">{bayHelp}</span>
                  </>}
                </div>
                {undoLine}
                <datalist id="energy-capacities">
                  {CELL_PRESETS.map((c) => <option key={c.name} value={c.capacity} label={c.name} />)}
                </datalist>
                <ul className="energy-list">
                  {sorted.map((m) => {
                    const s = status(m)
                    const sev = severity(s)
                    const fig = nightsFigure(m)
                    const open = editAll || openId === m.id
                    const name = nameOf(m)
                    // the charge shows only when it says something the verdict's "assumed full" line doesn't
                    const charge = m.charge !== m.capacity || caps.size > 1 ? `, ${m.charge} of ${m.capacity} kJ now` : ''
                    const field = (key: 'capacity' | 'charge' | 'received', text: string) => (
                      <label className={key === 'capacity' ? 'field energy-edit-max' : 'field'}>
                        <span>{text}<span className="energy-u">, kJ</span></span>
                        <input type="number" min={0} max={key === 'charge' ? m.capacity : undefined} inputMode="decimal" value={m[key]}
                          list={key === 'capacity' ? 'energy-capacities' : undefined}
                          onChange={(e) => update(m.id, { [key]: num(e.target.value) })} />
                      </label>
                    )
                    return (
                      <li key={m.id} className={`energy-row ${TONE[sev]}${open ? ' is-open' : ''}`} onClick={(e) => rowClick(e, m)}>
                        <div className="energy-fig" aria-hidden="true">
                          <span className="energy-num">{fig}</span>
                          <span className="energy-unit">{fig === '?' ? 'draw?' : fig === '!' ? 'tonight' : fig === '∞' ? 'never dry' : 'nights'}</span>
                        </div>
                        <div className="energy-main">
                          <div className="energy-head">
                            {swatch(m.name)}
                            <span className="energy-name">{name}</span>
                            {/* only tonight carries a sticker: the figure, pips and the row's button already say the rest */}
                            <span className={sev === 'tonight' ? STICKER[sev] : 'visually-hidden'}>{label(s)}</span>
                          </div>
                          <span className="fine energy-detail">
                            {m.draw === null ? <>Power use not set, gets {m.received} kJ a night</> : <>Uses {m.draw}, gets {m.received} kJ a night</>}{charge}
                          </span>
                        </div>
                        <div className="energy-gauge">
                          <Battery m={m} />
                          {m.draw === null && !open && m.id !== needsDraw?.id ? (
                            <button type="button" className="energy-setdraw" onClick={() => setDraw(m)} aria-label={`Set power use for ${name}`}>
                              Set power use
                            </button>
                          ) : (
                            <span className="fine energy-morning">
                              {m.draw === null ? '? kJ by morning' : <><b>{chargeAfter(m, 1)}</b> kJ by morning</>}
                            </span>
                          )}
                        </div>
                        {!editAll && (
                          <button type="button" id={`energy-open-${m.id}`} className="icon quiet energy-open" aria-expanded={open} aria-label={`Edit ${name}`} title="Edit numbers" onClick={() => toggleRow(m)}>
                            <Icon name="chevron" />
                          </button>
                        )}
                        {open && (
                          <fieldset className="energy-edit" onKeyDown={(e) => { if (e.key === 'Escape' && !editAll) closeRow(m) }}>
                            <legend className="visually-hidden">{name} numbers</legend>
                            <label className="field energy-edit-name">
                              <span>Name</span>
                              <input value={m.name} onChange={(e) => update(m.id, { name: e.target.value })} />
                            </label>
                            {field('charge', 'Charge now')}
                            {field('capacity', 'Battery max')}
                            <label className="field">
                              <span>Uses a night<span className="energy-u">, kJ</span></span>
                              <input id={`energy-draw-${m.id}`} type="number" min={0} inputMode="decimal"
                                placeholder="?" value={m.draw ?? ''}
                                onChange={(e) => update(m.id, { draw: e.target.value === '' ? null : num(e.target.value) })} />
                            </label>
                            {field('received', 'Gets a night')}
                            <span className="energy-edit-end">
                              <button type="button" className="danger" onClick={() => remove(m)} aria-label={`Remove ${name}`}>Remove</button>
                              {!editAll && <button type="button" onClick={() => closeRow(m)}>Done</button>}
                            </span>
                          </fieldset>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>

        <div className="energy-col energy-side">
          <section className={`win energy-gen ${TONE[genSev]}${genUnset ? ' is-unset' : ''}`} aria-labelledby="energy-gen">
            <h3 className="win-title" id="energy-gen">
              <span>Generator</span>
              {genShown && <span className="win-meta">Loses <b>{loss}</b> integrity a night</span>}
            </h3>
            {!genShown ? (
              <div className="win-body energy-gen-ask">
                <Icon name="generator" />
                <p>Running a generator? <span className="muted">Add it to see when it stops powering the store.</span></p>
                <button type="button" onClick={() => setGenAdded(true)}>Add my generator</button>
              </div>
            ) : (
              <div className="win-body">
                <div className="energy-integ">
                  <label htmlFor="energy-integrity">Integrity now</label>
                  <span className={STICKER[genSev]} aria-live="polite">{genSay}</span>
                  <span className="energy-integ-entry">
                    <input id="energy-integrity" className="energy-integ-input" type="number" min={0} inputMode="decimal" value={reactor.integrity}
                      aria-describedby="energy-integ-of" onChange={(e) => setReactor({ ...reactor, integrity: num(e.target.value) })} />
                    <span className="fine" id="energy-integ-of">of {genMax}{genUnset && <>, a new one. Type yours from the game.</>}</span>
                  </span>
                </div>
                <div className="energy-integ-meter" aria-hidden="true" style={{ '--fill': pct(reactor.integrity), '--mark': pct(STORE_POWER_THRESHOLD) } as CSSProperties}>
                  <div className="energy-integ-bar">
                    <span />
                    {notches.map((n) => <i key={n} style={{ left: pct(n) }} />)}
                  </div>
                  <p className="energy-integ-scale"><span className="energy-integ-off">Store off below {STORE_POWER_THRESHOLD}</span><span>{genMax}</span></p>
                </div>
                <dl className="facts energy-gen-facts" aria-live="polite">
                  <div><dt>Store power off</dt>{genFact(storeText, genWarn ? TONE[genSev] : '')}</div>
                  <div><dt>Explodes</dt>{genFact(boomText, boomNights !== null ? 'tone-danger' : '')}</div>
                </dl>
                <details className="fold">
                  <summary>How the generator works</summary>
                  <p className="fine">
                    It powers the whole store, not single machines, while integrity is above {STORE_POWER_THRESHOLD}, and
                    loses integrity every night. A new one starts at {genMax}.
                    {notches.length > 0 && <> Each notch on the bar is one night.</>}
                  </p>
                  <p className="fine">Repairs: {REACTOR.repairs.note}.</p>
                </details>
                <details className="fold">
                  <summary>Generator settings</summary>
                  <div className="energy-settings">
                    <label className="field">
                      <span>Base loss per night</span>
                      <input type="number" min={0} value={reactor.baseLoss}
                        onChange={(e) => setReactor({ ...reactor, baseLoss: num(e.target.value) })} />
                    </label>
                    <label className="field">
                      <span>Electronic Parts upgrades</span>
                      <input type="number" min={0} max={REACTOR.maxUpgrades.value} value={reactor.upgrades}
                        onChange={(e) => setReactor({ ...reactor, upgrades: Math.min(REACTOR.maxUpgrades.value, num(e.target.value)) })} />
                    </label>
                  </div>
                  <p className="fine">
                    Gives adjacent batteries {reactorOutput(reactor.upgrades)} kJ a night <span className="sticker tone-unverified">Unverified</span>
                  </p>
                </details>
              </div>
            )}
          </section>

          <section className="win energy-charge" aria-labelledby="energy-charge">
            <h3 className="win-title" id="energy-charge">
              <span>Ways to charge</span>
              <span className="win-meta">kJ a night</span>
            </h3>
            <div className="win-body is-flush">
              <ul className="rows">
                {/* where every "gets" figure above comes from: the bay's PowerBlocs, in the bay's own words */}
                {power && (
                  <li>
                    <a className="row energy-bayrow" href="#bay">
                      <span className="row-main">
                        <span className="energy-charge-name">Your Machine Bay</span>
                        <span className="fine">{powerSplit(power)}</span>
                      </span>
                      <Icon name="arrow" className="row-go" />
                    </a>
                  </li>
                )}
                {/* machines that skip the battery and pay for power instead */}
                {converters.length > 0 && (
                  <li className="row">
                    <span className="row-main">
                      <span className="energy-charge-name">Current Converters: about {converters.reduce((n, c) => n + c.credits, 0)} credits a night</span>
                      <span className="fine">{converters.map((c) => `${c.name}${c.floor ? ' (shop floor)' : ''} ${c.draw} kJ, ${c.credits} credits`).join('; ')}</span>
                    </span>
                  </li>
                )}
                {CHARGE_SOURCES.map((s) => (
                  <li key={s.name} className="row">
                    <span className="row-main">
                      <span className="energy-charge-name">
                        {s.name}
                        {/* the reactor's output tiers come from one guide only (data.ts) */}
                        {s.source === REACTOR.outputTiersUnverified.source && <> <span className="sticker tone-unverified">Unverified</span></>}
                      </span>
                      <span className="fine">{noBreak(s.kj)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="fine energy-charge-note">
                {POWER_SERVICE_NOTE.note} Sources: {[...new Set([...CHARGE_SOURCES.map((s) => s.source), POWER_SERVICE_NOTE.source])]
                  .map((u, i) => <span key={u}>{i > 0 && ', '}<SourceLink url={u} /></span>)}.
              </p>
            </div>
          </section>
        </div>

        {!empty && (
          <section className="win energy-nights" aria-labelledby="energy-sim">
            <h3 className="win-title" id="energy-sim">
              <span>Night by night</span>
              <span className="win-meta">kJ left each morning</span>
            </h3>
            <div className="win-body">
              <div className="toolbar energy-tools">
                <div className="stepper is-boxed" role="group" aria-label="Mornings shown">
                  <button type="button" className="icon quiet" aria-label="One night fewer" disabled={nights <= 1} onClick={() => setNights(nights - 1)}>
                    <Icon name="minus" />
                  </button>
                  <b role="status">{nights}</b>
                  <button type="button" className="icon quiet" aria-label="One night more" onClick={() => setNights(nights + 1)}>
                    <Icon name="plus" />
                  </button>
                </div>
                <span className="energy-step-label">{plural(nights, 'night')}</span>
                {nights !== SOON_NIGHTS && <button type="button" className="quiet" onClick={() => setNights(SOON_NIGHTS)}>Show {SOON_NIGHTS} nights</button>}
                <ul className="fine energy-key" aria-label="Key">
                  <li><i className="is-full" aria-hidden="true" />Still full</li>
                  <li><i className="is-low" aria-hidden="true" />A quarter or less left</li>
                  <li><i className="is-empty" aria-hidden="true" />Empty</li>
                </ul>
              </div>
              <div className={`table-wrap has-key-col${phone ? ' scroll-row' : ''}`} tabIndex={0} role="region" aria-labelledby="energy-sim">
                <table className="energy-sim" style={{ '--cols': sim.length + 1 } as CSSProperties}>
                  <caption className="visually-hidden">kJ left in each battery{genShown && <>, and the generator&apos;s integrity,</>} morning by morning</caption>
                  <thead>
                    <tr>
                      <th scope="col">Morning</th>
                      <th scope="col">Now</th>
                      {sim.map((n) => <th scope="col" key={n.night} aria-label={`Morning ${n.night}`}>{n.night}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((m) => (
                      <tr key={m.id}>
                        <th scope="row"><span className="energy-sim-name" title={nameOf(m)}>{swatch(m.name)}<span>{nameOf(m)}</span></span></th>
                        <td className="is-now">{chargeAfter(m, 0)}</td>
                        {sim.map((n, i) => {
                          if (m.draw === null) return <td key={n.night} className="is-unknown">?</td>
                          const c = n.charges[m.id]
                          const before = i === 0 ? chargeAfter(m, 0) : sim[i - 1].charges[m.id]
                          // a battery that stays full steps back, so the ones that fall read first
                          const tone = c === 0 ? 'is-empty' : c <= m.capacity / 4 ? 'is-low' : c === m.capacity && before === c ? 'is-full' : undefined
                          return (
                            <td key={n.night} className={tone}>
                              {c}{n.dry.includes(m.id) && <small>runs dry</small>}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                    {genShown && (
                      <tr className={`energy-sim-gen${genUnset ? ' is-unset' : ''}`}>
                        <th scope="row"><span className="energy-sim-name">Generator integrity{genUnset && <small> if new</small>}</span></th>
                        <td className={`is-now ${genCell(reactor.integrity) ?? ''}`}>
                          {reactor.integrity}
                          {genNote(reactor.integrity, Infinity) && <small>{genNote(reactor.integrity, Infinity)}</small>}
                        </td>
                        {sim.map((n, i) => {
                          const note = genNote(n.integrity, i === 0 ? reactor.integrity : sim[i - 1].integrity)
                          return (
                            <td key={n.night} className={genCell(n.integrity)}>
                              {n.integrity}{note && <small>{note}</small>}
                            </td>
                          )
                        })}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </div>

      <details className="disclosure energy-how">
        <summary>How this works / sources</summary>
        <div>
          <p className="fine">
            Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell). The big figure on each machine is how many
            nights until its battery is empty; the pips show its charge, with the faded ones used up tonight. Each
            machine&apos;s swatch is its colour on the Machine Bay, and a repeated machine carries its number there
            (Water Purifier 2); green, orange and red always mean fine, soon and tonight.
          </p>
          <p className="fine">
            The game doesn&apos;t say whether charging or use happens first in a night; this applies the difference once per
            night and keeps each battery between 0 and its max. Machines whose draw isn&apos;t known (or varies, like the
            Bottle Printer) show &quot;Draw unknown&quot; until you set it.
          </p>
          <p className="fine">
            Machine draws:{' '}
            {[...new Set(MACHINE_PRESETS.map((p) => p.source))].map((s, i) => (
              <span key={s}>{i > 0 && ', '}<SourceLink url={s} /></span>
            ))}.
            Generator: <SourceLink url={REACTOR.storePowerAbove.source} />,{' '}
            <SourceLink url={REACTOR.baseLossPerNight.source} /> (18/night base, output tiers),{' '}
            <SourceLink url={REACTOR.startIntegrity.source} /> (starts at 100).
          </p>
        </div>
      </details>
    </div>
  )
}
