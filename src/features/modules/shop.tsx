// Whole-shop view: every machine from the save, ranked, each with a goal; then one plan that shares all modules out.
// Each machine is one summary line that already answers (its goal stat now, or before → after the plan); its controls
// open on demand, or all at once with Edit all. The side column holds the spare modules and the one action.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import { SHOP_KEY, type Shop, type ShopMachine } from '../../lib/save/apply'
import { TRAITS, TYPE_COLOR, type Machine, type Stats } from './data'
import { reached } from './calc'
import { bayMask, evaluate, type Goal, type Piece, type Placed } from './layout'
import { BayGrid, BayKey, BayThumb, Mini } from './parts'
import { KEYS, nameOf, signed, STAT, statTag, statTitle, typeColor } from './helpers'
import { defaultGoal, machineInfo, modeOf, ordered, planShop, statsNow, type Amount, type Mode, type ShopPrefs, type ShopResult } from './shopPlan'

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: 'plan', label: 'Plan', help: 'Gives and takes modules' },
  { id: 'keep', label: 'Keep as is', help: 'Not touched: its modules stay put.' },
  { id: 'empty', label: 'Empty it', help: 'Its modules go to the other machines.' },
]
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
/** A machine's setting in plain words, for its row: what happens to its modules when the shop is planned. */
const settingWords = (mode: Mode, a: Amount) =>
  mode === 'keep' ? 'keeps its own' : mode === 'empty' ? 'gives its modules away' : a === 'share' ? 'gets spares' : a === 'max' ? 'gets spares first' : `gets spares first, up to ${a}%`
const traitNames = (ids: string[]) => ids.map((t) => TRAITS.find((x) => x.id === t)?.name ?? t).join(', ')

/** The modules where the save has them now. Null when any lacks a saved spot: then nothing is estimated.
 *  Nodes count as 'node', as the planner reads them, so Receiver and Support Node bonuses hold. */
const placedNow = (m: ShopMachine): Placed[] | null =>
  m.pieces.every((p) => p.at?.[0])
    ? m.pieces.map((p) => ({ piece: { ...p, kind: p.kind.startsWith('node') ? 'node' : p.kind }, copy: 0, cells: p.at![0] }))
    : null

/** "2 Overclock, 1 Corrupted": modules the plan uses nowhere, by name. Each machine's Take out list says where they are. */
const leftover = (moves: { piece: Piece }[]) =>
  [...moves.reduce((m, u) => m.set(nameOf(u.piece), (m.get(nameOf(u.piece)) ?? 0) + 1), new Map<string, number>())].map(([n, c]) => `${c} ${n}`).join(', ')

/** The goal's tiers this total reaches, and the highest one by name. */
function tiers(info: Machine | null, goal: Goal, t: Stats) {
  const list = info?.targets.filter((x) => x.stat === goal) ?? []
  const hit = list.filter((x) => reached(t, x))
  return { of: list.length, hit: hit.length, top: hit[hit.length - 1], next: list.find((x) => !reached(t, x)) }
}

/** The goal's thresholds as a row of pips, filled up to the ones reached; the words ride in the label.
 *  `was` is today's count once a plan has run: a threshold the plan gives up keeps an orange outline. */
function Pips({ of, hit, was = hit }: { of: number; hit: number; was?: number }) {
  const say = `${hit} of ${of} thresholds reached${was > hit ? `, ${was - hit} fewer than now` : was < hit ? `, ${hit - was} more than now` : ''}`
  if (of > 8) return <span className="shop-pips is-count" title={say}>{hit}/{of}<span className="visually-hidden"> thresholds reached</span></span>
  return (
    <span className="shop-pips" role="img" aria-label={say} title={say}>
      {Array.from({ length: of }, (_, i) => <i key={i} className={i < hit ? 'is-on' : i < was ? 'is-lost' : undefined} />)}
    </span>
  )
}

/** `switcher` is the page's One machine / Whole shop control; `onOne` opens One machine. */
export default function ShopView({ switcher, onOne }: { switcher: ReactNode; onOne: () => void }) {
  const [shop] = useLocalStorage<Shop | null>(SHOP_KEY, null)
  const [prefs, setPrefs] = useLocalStorage<ShopPrefs>('modules:shopPrefs', { order: [], mode: {}, goal: {} })
  const [result, setResult] = useState<ShopResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [moved, setMoved] = useState<string | null>(null)
  const [changed, setChanged] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [said, say] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const tops = useRef(new Map<string, number>())
  const lastOrder = useRef('')
  const dragFrom = useRef(-1)
  const live = useRef<{ list: ShopMachine[]; moveTo: (key: string, to: number) => void; tell: (key: string, to: number) => void } | null>(null)
  const machines = shop?.machines ?? []
  const list = shop ? ordered(shop, prefs) : []
  const orderKey = list.map((m) => m.key).join('|')

  // a re-ranked row slides from where it was (FLIP); only when the order changed, never on open or close
  useLayoutEffect(() => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>(':scope > li')
    if (!rows) return
    const slide = lastOrder.current !== '' && lastOrder.current !== orderKey && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    lastOrder.current = orderKey
    rows.forEach((r) => {
      const k = r.dataset.key!
      const was = tops.current.get(k)
      tops.current.set(k, r.offsetTop)
      if (slide && was !== undefined && was !== r.offsetTop)
        r.animate([{ transform: `translateY(${was - r.offsetTop}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    })
  })

  const openable = list.map((m) => m.key)
  const allOpen = open.size > 0 && openable.every((k) => open.has(k))
  const toggle = (key: string) => {
    const next = new Set(open)
    if (!next.delete(key)) next.add(key)
    setOpen(next)
  }
  const change = (key: string | null, p: Partial<ShopPrefs>) => {
    setPrefs({ ...prefs, order: list.map((m) => m.key), ...p })
    setResult(null)
    setChanged(key)
  }
  /** Puts a machine at rank `to` (0-based). Changing the order drops the plan, as any setting does. */
  const moveTo = (key: string, to: number) => {
    const order = list.map((m) => m.key).filter((k) => k !== key)
    order.splice(to, 0, key)
    change(null, { order })
    setMoved(key)
  }
  const tell = (key: string, to: number) => say(`${list.find((m) => m.key === key)!.name} moved to ${ordinal(to + 1)}`)
  const refocus = (sel: string) => setTimeout(() => document.querySelector<HTMLButtonElement>(sel)?.focus())
  const keyMove = (e: KeyboardEvent, key: string, i: number) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
    if (to < 0 || to >= list.length || to === i) return
    e.preventDefault()
    moveTo(key, to)
    tell(key, to)
    refocus(`[data-grip="${CSS.escape(key)}"]`)
  }
  const stepMove = (key: string, i: number, d: number) => {
    moveTo(key, i + d)
    tell(key, i + d)
    // keep focus on the same arrow while it still has somewhere to go, else the other one
    const at = i + d
    refocus(`[data-rank="${CSS.escape(key)}"][data-dir="${d < 0 && at > 0 ? 'up' : d > 0 && at < list.length - 1 ? 'down' : d < 0 ? 'down' : 'up'}"]`)
  }
  // pointer drag on the grip: the row swaps past a neighbour once the pointer crosses that neighbour's middle.
  // Window listeners and this render's helpers via a ref, since React moves the row's node mid-drag (which drops pointer capture).
  const dragStart = (e: PointerEvent<HTMLButtonElement>, key: string) => {
    if (e.button !== 0) return
    dragFrom.current = list.findIndex((m) => m.key === key)
    setDragging(key)
    const move = (ev: globalThis.PointerEvent) => {
      const ol = listRef.current
      if (!ol || !live.current) return
      const top = ol.getBoundingClientRect().top
      const from = live.current.list.findIndex((m) => m.key === key)
      let to = from
      ;[...ol.children].forEach((li, i) => {
        // layout positions (offsetTop), so a row still sliding into place doesn't throw the count off
        const el = li as HTMLElement
        const mid = top + el.offsetTop + (el.firstElementChild as HTMLElement).offsetHeight / 2
        if (i < from && ev.clientY < mid) to = Math.min(to, i)
        if (i > from && ev.clientY > mid) to = Math.max(to, i)
      })
      if (to !== from) live.current.moveTo(key, to)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDragging(null)
      const to = live.current?.list.findIndex((m) => m.key === key) ?? -1
      if (to !== dragFrom.current) live.current?.tell(key, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  useLayoutEffect(() => {
    live.current = { list, moveTo, tell }
  })

  if (!machines.length)
    return (
      <>
        <div className="page-bar">{switcher}</div>
        <section className="win" aria-labelledby="shop-h">
          <div className="win-title"><span id="shop-h">Machines</span></div>
          <div className="win-body">
            <div className="empty">
              <p>No machines yet</p>
              <p className="muted">Your save lists every machine's modules and your spares. Load it, rank your machines, and one plan shares the modules out.</p>
              <div className="empty-actions">
                <button type="button" className="primary" onClick={openSaveLoader}>Load my save</button>
                <button type="button" className="link" onClick={onOne}>or plan one machine</button>
              </div>
            </div>
          </div>
        </section>
      </>
    )

  const run = () => {
    setBusy(true)
    // let the button show "Planning…" before the search blocks the page for a moment
    setTimeout(() => {
      setResult(planShop(shop!, prefs))
      setBusy(false)
    }, 30)
  }
  const plan = (key: string) => result?.plans.find((p) => p.machine.key === key)
  const spares = shop!.spares ?? []
  const go = (
    <button type="button" className="primary" onClick={run} disabled={busy}>
      {busy ? 'Planning…' : result ? 'Plan again' : 'Plan my shop'}
    </button>
  )

  // the plan in totals: moves, machines it raises, thresholds it reaches (only where today's figure is known)
  const totals = result && (() => {
    let moves = 0, raised = 0, planned = 0, tierBefore = 0, tierAfter = 0
    for (const pl of result.plans) {
      moves += pl.moveIn.length
      if (pl.mode !== 'plan') continue
      planned++
      const now = placedNow(pl.machine)
      if (!now) continue
      const before = evaluate(now).total
      if (pl.layout.total[pl.goal] > before[pl.goal]) raised++
      tierBefore += tiers(pl.info, pl.goal, before).hit
      tierAfter += tiers(pl.info, pl.goal, pl.layout.total).hit
    }
    return { moves, raised, planned, tierBefore, tierAfter }
  })()
  // the plan's state: orange while it reaches fewer thresholds than today, green while it raises machines and loses none
  const verdictTone = !totals || !totals.moves ? '' : totals.tierAfter < totals.tierBefore ? 'tone-warn' : totals.raised > 0 ? 'tone-ok' : ''

  // spares that are the same module read as one line with a count
  const spareLines = [...spares.reduce((acc, p) => {
    const sig = JSON.stringify([nameOf(p), p.cells, p.stats, p.traits])
    const had = acc.get(sig)
    acc.set(sig, had ? { ...had, n: had.n + Math.max(1, p.count) } : { p, n: Math.max(1, p.count) })
    return acc
  }, new Map<string, { p: (typeof spares)[number]; n: number }>()).values()]
  const spareCount = spareLines.reduce((n, s) => n + s.n, 0)
  let unverified = false

  return (
    <>
      <div className="page-bar">
        {switcher}
        <p className="page-bar-meta">{plural(list.length, 'machine')} · {plural(spareCount, 'spare module')}</p>
      </div>
      <div className="split shop-split" style={{ '--aside': '340px' } as CSSProperties}>
        <section className="win" aria-labelledby="shop-h">
          <div className="win-title">
            <span id="shop-h">Machines</span>
            <span className="win-meta">
              <span className="fine shop-hint">
                <span className="when-split">Drag to set who gets modules first</span>
                <span className="when-stacked">Top gets modules first</span>
              </span>
              <button type="button" className="quiet shop-all" aria-pressed={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(openable))}>
                Edit all
              </button>
            </span>
          </div>
          <div className="win-body is-flush shop">
            <p className="visually-hidden" aria-live="polite">{said}</p>
            <ol ref={listRef} className="rows shop-list" aria-label="Machines, in the order they pick modules">
              {list.map((m, i) => {
                const info = machineInfo(m)
                const mode = modeOf(m, prefs)
                const goal = prefs.goal[m.key] ?? defaultGoal(info)
                const amount = prefs.amount?.[m.key] ?? 'share'
                const pl = plan(m.key)
                const isOpen = open.has(m.key)
                const editId = `shop-edit-${m.key.replace(/[^\w-]/g, '-')}`
                const now = placedNow(m)
                const nowStats = now ? evaluate(now).total : null
                const tag = statTag(statsNow(m))
                const mask = pl?.mask ?? bayMask(m.stage, info?.bay === 'evaporator')
                const shown = pl && pl.mode !== 'keep' ? pl.layout.placed : now
                const after = pl?.mode === 'plan' ? pl.layout.total : null
                const under = typeof amount === 'number' && after !== null && after[goal] < amount
                const tierNow = info && nowStats ? tiers(info, goal, after ?? nowStats) : null
                const gained = info && nowStats && after ? tiers(info, goal, after).hit > tiers(info, goal, nowStats).hit : false
                const tone = !after ? '' : typeof amount === 'number' ? (under ? 'tone-warn' : 'tone-ok') : nowStats && after[goal] < nowStats[goal] ? 'tone-warn' : gained || (tierNow && tierNow.of > 0 && tierNow.hit === tierNow.of) ? 'tone-ok' : ''
                const showFig = info && nowStats && mode !== 'empty'
                const moves = !pl
                  ? plural(m.pieces.length, 'module')
                  : pl.mode === 'keep'
                    ? 'Kept as is'
                    : [pl.moveIn.length && `Bring in ${pl.moveIn.length}`, pl.takeOut.length && `${pl.moveIn.length ? 'take' : 'Take'} out ${pl.takeOut.length}`].filter(Boolean).join(', ') || 'No changes'
                // the setting in words; the goal is named once, by the figure, unless there is no figure
                const setting = info ? settingWords(mode, amount) : 'keeps its own'
                if (showFig && !under && tierNow?.next?.unverified) unverified = true
                // one fine line under every row: the next threshold, or why there is none
                const next = !info
                  ? <>No data for this machine yet, so its modules stay put</>
                  : mode === 'empty'
                    ? <>Its modules go to the machines above and below it</>
                    : !nowStats
                      ? <>Its modules' spots aren't in the save, so there's no figure yet</>
                      : under
                        ? <span className="tone-warn">Short of {amount}% {STAT[goal]}</span>
                        : tierNow && tierNow.next
                          ? (
                            <>
                              Next: {tierNow.next.label} at {tierNow.next.need}%
                              {tierNow.next.unverified && <span className="sticker is-dot tone-unverified" title="Unverified"><span className="visually-hidden"> (unverified)</span></span>}
                            </>
                          )
                          : tierNow && tierNow.top
                            ? <><Icon name="check" size={14} className="shop-next-ok" /> Top reached: {tierNow.top.label}</>
                            : <>No known thresholds; more {STAT[goal]} helps</>
                return (
                  <li
                    key={m.key}
                    data-key={m.key}
                    className={`shop-machine is-${mode} ${isOpen ? 'is-open' : ''} ${dragging === m.key ? 'is-dragging' : ''} ${moved === m.key && !dragging ? 'flash' : ''}`}
                    onAnimationEnd={(e) => e.target === e.currentTarget && setMoved(null)}
                  >
                    <div className="shop-line">
                      <button
                        type="button"
                        className="icon quiet shop-grip"
                        data-grip={m.key}
                        aria-label={`Move ${m.name}`}
                        aria-describedby="shop-grip-help"
                        onKeyDown={(e) => keyMove(e, m.key, i)}
                        onPointerDown={(e) => dragStart(e, m.key)}
                      >
                        <Icon name="grip" size={18} />
                      </button>
                      <button type="button" className={`row shop-toggle ${tone}`} aria-expanded={isOpen} aria-controls={isOpen ? editId : undefined} onClick={() => toggle(m.key)}>
                        <span className="shop-rank">{i + 1}</span>
                        {shown ? <BayThumb mask={mask} placed={shown} /> : <span className="mod-thumb is-unknown" aria-hidden="true" />}
                        <b className="shop-name">{m.name}{tag && <span className="shop-tag" title={statTitle(statsNow(m))}> {tag}</span>}</b>
                        {/* keyed on the words, so a changed setting replays the flash */}
                        <span key={setting} className={`fine shop-sum ${changed === m.key ? 'flash' : ''}`} onAnimationEnd={() => setChanged(null)}>
                          {moves} · {showFig && mode === 'plan' && <span className="shop-sum-goal">{STAT[goal]}, </span>}{setting}
                        </span>
                        {showFig && (
                          <span className="shop-fig">
                            {after && <span className="shop-from">{signed(nowStats[goal])}% → </span>}
                            <b>{signed((after ?? nowStats)[goal])}%</b>{' '}
                            <span className="shop-stat">{STAT[goal]}</span>
                          </span>
                        )}
                        <span className="fine shop-next">
                          {showFig && !under && tierNow && tierNow.of > 0 && <Pips of={tierNow.of} hit={tierNow.hit} was={after && nowStats ? tiers(info, goal, nowStats).hit : undefined} />}
                          <span>{next}</span>
                        </span>
                        <Icon name="chevron" size={16} className="shop-chev" />
                      </button>
                    </div>
                    {isOpen && (
                      <div className="shop-open" id={editId}>
                        <div className="shop-edit">
                          <div className="field">
                            <span id={`${editId}-rank`}>Rank</span>
                            <div className="shop-rankctl" role="group" aria-labelledby={`${editId}-rank`}>
                              <button type="button" className="icon" data-rank={m.key} data-dir="up" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => stepMove(m.key, i, -1)}><Icon name="up" size={18} /></button>
                              <button type="button" className="icon" data-rank={m.key} data-dir="down" aria-label={`Move ${m.name} down`} disabled={i === list.length - 1} onClick={() => stepMove(m.key, i, 1)}><Icon name="down" size={18} /></button>
                              <span className="fine">{ordinal(i + 1)} of {list.length}</span>
                            </div>
                          </div>
                          {info ? (
                            <div className="field">
                              <span>What to do</span>
                              <div className="seg" role="group" aria-label={`What to do with ${m.name}`}>
                                {MODES.map((x) => (
                                  <button key={x.id} type="button" aria-pressed={mode === x.id} title={x.help} onClick={() => change(m.key, { mode: { ...prefs.mode, [m.key]: x.id } })}>
                                    {x.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <p className="fine shop-edit-note">There's no data for this machine yet, so its modules stay where they are.</p>
                          )}
                          {info && mode === 'plan' && (
                            <>
                              <div className="field">
                                <span>Goal</span>
                                <div className="seg" role="group" aria-label={`Goal for ${m.name}`}>
                                  {KEYS.filter((k) => info.weight[k] > 0).map((k) => (
                                    <button key={k} type="button" aria-pressed={goal === k} style={{ '--chip': TYPE_COLOR[k], '--chip-ink': 'var(--ink)' } as CSSProperties} onClick={() => change(m.key, { goal: { ...prefs.goal, [m.key]: k } })}>
                                      <i className="mod-dot" aria-hidden="true" />
                                      {STAT[k]}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="field">
                                <span>Gets spares</span>
                                <div className="seg" role="group" aria-label={`How ${m.name} gets spares`}>
                                  <button type="button" aria-pressed={amount === 'share'} title="Takes turns with the other machines" onClick={() => change(m.key, { amount: { ...prefs.amount, [m.key]: 'share' } })}>Take turns</button>
                                  <button type="button" aria-pressed={amount === 'max'} title="Picks before the machines that take turns, as much as helps" onClick={() => change(m.key, { amount: { ...prefs.amount, [m.key]: 'max' } })}>First</button>
                                  <label className={`shop-upto ${typeof amount === 'number' ? 'is-on' : ''}`} title="Picks first, but stops at this figure">
                                    Up to
                                    <input
                                      type="number" min={1} max={999} inputMode="numeric" placeholder="100"
                                      value={typeof amount === 'number' ? amount : ''}
                                      aria-label={`Target ${STAT[goal]} for ${m.name}`}
                                      onChange={(e) => change(m.key, { amount: { ...prefs.amount, [m.key]: e.target.value ? Math.max(1, Number(e.target.value)) : 'share' } })}
                                    />
                                    %
                                  </label>
                                </div>
                              </div>
                            </>
                          )}
                          {info && mode !== 'plan' && <p className="fine shop-edit-note">{MODES.find((x) => x.id === mode)!.help}</p>}
                        </div>
                        {pl && pl.mode !== 'keep' && (
                          <div className="shop-result">
                            {pl.mode === 'plan' && (
                              <div className="shop-bay">
                                <BayGrid mask={pl.mask} layout={pl.layout} />
                                <BayKey layout={pl.layout} />
                              </div>
                            )}
                            <div className="shop-result-main">
                              <dl className="shop-totals">
                                {KEYS.filter((k) => !info || info.weight[k] > 0).map((k) => (
                                  <div key={k}>
                                    <dt className="label">{STAT[k]}</dt>
                                    <dd>
                                      <b className={pl.layout.total[k] > pl.before[k] ? 'mod-up' : pl.layout.total[k] < pl.before[k] ? 'mod-down' : ''}>{signed(pl.layout.total[k])}%</b>{' '}
                                      {nowStats && <span className="fine">now {signed(nowStats[k])}%</span>}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                              {under && (
                                <p className="callout tone-warn">Can't reach {amount}% {STAT[pl.goal]} with the modules left over: this gets {signed(pl.layout.total[pl.goal])}%. Rank it higher or set machines above it to take turns.</p>
                              )}
                              {pl.moveIn.length > 0 && (
                                <div className="shop-moves">
                                  <span className="label">Bring in</span>
                                  <ul>
                                    {pl.moveIn.map((mv, j) => (
                                      <li key={j}>
                                        <i className="mod-dot" style={{ '--chip': typeColor(mv.piece.kind, mv.piece.stats) } as CSSProperties} aria-hidden="true" />
                                        <span>
                                          {nameOf(mv.piece)}
                                          {mv.piece.traits.length > 0 && ` (${traitNames(mv.piece.traits)})`}{' '}
                                          <span className="fine">from {mv.from}</span>
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {pl.takeOut.length > 0 && (
                                <div className="shop-moves">
                                  <span className="label">Take out</span>
                                  <ul>
                                    {pl.takeOut.map((p, j) => (
                                      <li key={j}>
                                        <i className="mod-dot" style={{ '--chip': typeColor(p.kind, p.stats) } as CSSProperties} aria-hidden="true" />
                                        <span>{nameOf(p)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
            {unverified && (
              <p className="fine shop-legend">
                <span className="sticker is-dot tone-unverified" aria-hidden="true" /> Unverified threshold: no source confirms it yet
              </p>
            )}
            <p className="visually-hidden" id="shop-grip-help">Arrow keys move it up or down the ranking.</p>
          </div>
        </section>

        <aside className="split-aside stack shop-side" aria-label="Plan">
          <section className={`win verdict shop-ready ${verdictTone}`} aria-labelledby="shop-ready-h">
            <div className="win-title"><span id="shop-ready-h">{!totals ? 'Plan' : totals.moves ? 'Plan ready' : 'Nothing to move'}</span></div>
            <div className="win-body">
              <div role="status">
                {!totals ? (
                  <>
                    <p className="verdict-say">Not planned yet</p>
                    <p className="verdict-sub">One plan shares your spares and the modules in your machines, top of the ranking first.</p>
                  </>
                ) : totals.moves ? (
                  <>
                    <p className="verdict-say">{plural(totals.moves, 'move')} {totals.moves === 1 ? 'raises' : 'raise'} {totals.raised} of {plural(totals.planned, 'machine')}</p>
                    <p className="verdict-sub">
                      {totals.tierAfter === totals.tierBefore
                        ? `${plural(totals.tierAfter, 'threshold')} reached, as now.`
                        : totals.tierAfter < totals.tierBefore
                          ? `${plural(totals.tierAfter, 'threshold')} reached, ${totals.tierBefore - totals.tierAfter} fewer than now: the orange rows lose some.`
                          : `${plural(totals.tierAfter, 'threshold')} reached, ${totals.tierAfter - totals.tierBefore} more than now.`}
                    </p>
                  </>
                ) : (
                  <p className="verdict-sub">These goals are already met as well as your modules allow.</p>
                )}
                {result && result.unused.length > 0 && <p className="fine shop-ready-say">Left over: {leftover(result.unused)}. They don't fit or would lower a goal.</p>}
              </div>
              <div className="verdict-actions shop-go">
                {go}
                <p className="fine">{totals && totals.moves ? 'Open a machine to see which modules to move.' : 'Machines set to Keep as is are left alone.'}</p>
              </div>
            </div>
          </section>
          <section className="win" aria-labelledby="shop-spares-h">
            <div className="win-title">
              <span id="shop-spares-h">Spare modules</span>
              <span className="win-meta">{spareCount}</span>
            </div>
            <div className="win-body is-flush">
              {spareLines.length ? (
                <ul className="rows shop-spares">
                  {spareLines.map(({ p, n }, i) => (
                    <li key={i} className="row">
                      <span className="shop-spare-shape"><Mini cells={p.cells} color={typeColor(p.kind, p.stats)} /></span>
                      <span className="row-main">
                        <b>{nameOf(p).replace(/ Module$/, '')}</b>
                        {(p.stats && statTag(p.stats)) || p.traits.length ? (
                          <span className="fine">{[p.stats && statTag(p.stats), traitNames(p.traits)].filter(Boolean).join(' · ')}</span>
                        ) : null}
                      </span>
                      {n > 1 && <span className="row-end">× {n}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="fine shop-nospare">No spare modules in your save: the plan moves modules between machines.</p>
              )}
              <details className="fold shop-how">
                <summary>How sharing works</summary>
                <p className="fine">The plan pools these spares with the modules of every machine not set to Keep as is, then hands them out down your ranking.</p>
                <p className="fine">Machines that get spares first (First, or Up to a figure) pick in rank order; the rest take turns, so one machine doesn't take everything.</p>
                <p className="fine">Machine-only modules stay in their own machine. Drag a machine by its grip, or focus the grip and use the arrow keys, to rank it.</p>
              </details>
            </div>
          </section>
        </aside>
      </div>
      <div className="action-bar">
        <span className="fine">{totals && totals.moves ? `${plural(totals.moves, 'move')}, ${totals.raised} of ${totals.planned} raised` : `${plural(spareCount, 'spare module')} to share`}</span>
        {go}
      </div>
    </>
  )
}
