import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, type IconName } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import { colorOfPart } from '../../lib/partColor'
import { partNo } from '../../lib/partNo'
import { bayPower, type BayPower } from '../../lib/bayPower'
import { machineNames } from '../../lib/machineNames'
import { isExample, STORE_KEY, type Bay } from '../bay/model'
import { results } from '../bay/results'
import { readBay as energyBayItems } from '../energy/bay'
import { nightsUntilEmpty, type Machine } from '../energy/projection'
import { SOON_NIGHTS, status, worstFirst } from '../energy/simulate'
import BayPicture, { readBay } from './BayPicture'
import { headline, summarize, type Tone } from './summary'
import './tonight.css'

const get = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`
const read = (key: string): unknown => {
  try {
    return JSON.parse(get(key) ?? 'null')
  } catch {
    return null
  }
}
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })
const finite = (...v: unknown[]) => v.every((n) => typeof n === 'number' && Number.isFinite(n))
const vars = (v: Record<string, string | number>) => v as CSSProperties
const key = (s: string) => s.trim().toLowerCase()
/** "a", "a and b", "a, b, and c" */
const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${xs.length > 2 ? ',' : ''} and ${xs[xs.length - 1]}`)

/** Energy's machine list in its stored order, read the way summary.ts reads it (display only). */
function machines(): Machine[] {
  const raw = read('energy:machines')
  return (Array.isArray(raw) ? raw : []).filter(
    (m): m is Machine => !!m && typeof m.name === 'string' && finite(m.capacity, m.charge, m.received) && (m.draw === null || finite(m.draw)),
  )
}

/** The power story in one sentence: what the bay makes and where it goes (bayPower's numbers, the Power words). */
function splitLine(p: BayPower): string | null {
  if (!p.need) return null
  const parts = [p.short ? `${p.fed} reach your machines, which draw ${p.need}` : `your machines get all ${p.need} they draw`]
  if (p.toParts) parts.push(`${p.toParts} go to cells and other parts`)
  if (p.over) parts.push(`${p.over} go past what machines draw`)
  // two clauses after a "which" clause need the comma before "and"
  const list = parts.length === 2 ? `${parts[0]}, and ${parts[1]}` : and(parts)
  return `Your bay makes ${p.kj} kJ a night: ${list}.`
}

/** Energy's word on one machine, for the nights column: a count, or why there is none. */
type Nights = { n: number } | { none: string }

type Short = { uid: string; name: string; color: string; fed: number; need: number; nights: Nights }

/**
 * Machines the bay feeds less than they draw (the Bay's own per-part figures), biggest gap first.
 * Energy's nights ride along only when its row is surely the same tile: the names pair through machineNames, Energy
 * has as many rows of that name as the bay has tiles, and the row still gets what the tile gets. Otherwise "—".
 */
const nightsOf = (s: Short) => ('n' in s.nights ? s.nights.n : Infinity)

function shortOf(bay: Bay, ms: Machine[], names: Map<string, string>): Short[] {
  const got = new Map(results(bay).charged.map((r) => [r.item.uid, r.kj]))
  const tiles = bay.items.filter((it) => it.kind === 'target')
  const count = (xs: { name: string }[], k: string) => xs.filter((x) => key(x.name) === k).length
  const byName = new Map(ms.map((m) => [key(names.get(m.id) ?? m.name), m]))
  return bay.items
    .flatMap((it) => {
      const kj = got.get(it.uid) ?? 0
      const fed = Math.min(it.need ?? 0, kj)
      if (!it.need || fed >= it.need) return []
      const name = it.name + partNo(bay.items, it)
      const m = byName.get(key(name))
      const same = !!m && count(ms, key(it.name)) === count(tiles, key(it.name)) && m.received === kj
      const s = same ? status(m) : null
      const nights: Nights = !s ? { none: "Energy doesn't know this one" }
        : s.kind === 'tonight' ? { n: 1 }
        : s.kind === 'soon' || s.kind === 'ok' ? { n: s.nights }
        : s.kind === 'self' ? { none: "Energy's power use for it is covered, so it counts no nights" }
        : { none: 'Energy has no power use for it yet' }
      return [{ uid: it.uid, name, color: colorOfPart(it), fed, need: it.need, nights }]
    })
    // first to run dry first, then the biggest shortfall
    .sort((a, b) => nightsOf(a) - nightsOf(b) || b.need - b.fed - (a.need - a.fed))
}

/** One line of "Your night": icon plate, name with at most one sticker, one fine line, then a figure or a step. */
type Row = {
  key: string
  href: string
  icon: IconName
  name: string
  tone?: Tone
  sticker?: { text: string; filled?: boolean }
  facts: ReactNode
  /** The answer at the end, with its unit. Without one, the row shows its step there (unless the verdict already does). */
  figure?: ReactNode
  unit?: string
  /** The figure's own colour when it differs from the row's (a battery figure in a generator warning). */
  figureTone?: Tone
  /** What following the row does; always part of the link's name. */
  step: string
}

const ROWS_SHOWN = 6

// Read once on mount: the shell remounts this tab after a save import, and tabs remount on every switch.
export default function Tonight() {
  const [t] = useState(() => summarize(get))
  const [bay] = useState(() => readBay(get))
  const [ms] = useState(machines)
  // Energy's names for its rows, numbered like the bay's tiles (the same items Energy itself numbers them by)
  const [names] = useState(() => machineNames(ms, energyBayItems(get(STORE_KEY)) ?? []))
  // a machine pointed at in "What runs short" lights up in the bay picture
  const [hint, setHint] = useState<string | null>(null)
  const h = headline(t)
  const p = t.power
  const nameOf = (m: Machine) => names.get(m.id) ?? m.name

  // the bay's own power story: a bay that leaves machines short is a warning even before Energy can count nights
  const own = bay && !isExample(bay) ? bay : null
  const bp = own ? bayPower(own) : null
  const short = bp?.short ?? 0
  const hungry = own && short > 0 ? shortOf(own, ms, names) : []

  // the first machine Energy can count running dry: the one figure the verdict, the Power row and the list all share
  const firstDry = worstFirst(ms.filter((m) => m.draw !== null)).find((m) => nightsUntilEmpty(m) !== null)
  const dryS = firstDry ? status(firstDry) : null
  const dryWhen = !dryS ? '' : dryS.kind === 'soon' || dryS.kind === 'ok' ? `in\u00a0${dryS.nights}\u00a0nights` : 'tonight'

  const empty = !t.save && !t.buy && !t.inventory && (!t.bay || t.bay.example)
  const about = t.generator?.tonight ? 'gen' : p && (p.severity === 'tonight' || p.severity === 'soon') ? 'power' : t.buy?.length ? 'buy' : null
  const unknown = ms.filter((m) => m.draw === null)
  // The answer, then what it means, then one action: the summary's urgent title wins as is, then a short bay, then the summary
  const [say, tone]: [string, Tone] =
    about ? [h.title.split('; ')[0], h.tone]
    : short > 0 ? [`${short} kJ short a night`, 'warn']
    : empty ? ['Nothing planned yet', 'info']
    : !p ? ['No warnings yet', 'info']
    : p.severity === 'unknown' ? ["Can't tell yet", 'info']
    : [p.text.split('; ')[0], h.tone]
  // The save already filled the bay, so the fallback step is to pull power from it (Energy's first button does that).
  // Labels follow the app's one verb pair for power (DESIGN rule 12): "Check power", "Set power use".
  const next = h.next?.label === 'Add your machines' && !!t.bay && !t.bay.example ? { label: 'Check power', href: '#energy' }
    : h.next?.label === 'Set the missing draw' ? { ...h.next, label: 'Set power use' }
    : h.next ?? (short > 0 ? { label: 'Arrange my bay', href: '#bay' } : null)
  // the action's hint names what it fixes
  const hint4next = next?.label === 'Set power use' && unknown.length
    ? unknown.length === 1 ? `${nameOf(unknown[0])} has no power use yet` : `${unknown.length} machines have no power use yet`
    : null

  const worst = worstFirst(ms)[0]
  const g = t.generator
  const split = bp && splitLine(bp)
  const named = firstDry && say.includes(firstDry.name)
  // At most two short sentences: an urgent title keeps its own detail, then the bay's split when it leaves machines short;
  // otherwise the split, then the first machine to run dry. Never a "can't count": the action's hint says what is missing.
  const subs = (about ? [
    about === 'power' && worst && worst.draw !== null && `It gets ${worst.received} kJ a night and uses ${worst.draw}.`,
    about === 'buy' && 'Your Chemicals plan needs more than your inventory holds.',
    short > 0 && split,
  ] : [
    empty && 'Load your save and this fills in your inventory, Machine Bay and power.',
    split,
    firstDry && !named && (dryWhen === 'tonight' ? `${nameOf(firstDry)} runs dry tonight.` : `${nameOf(firstDry)} is first to run dry, ${dryWhen}.`),
    !empty && !p && "Energy has no machines yet, so nights aren't counted.",
  ]).filter((s): s is string => !!s).slice(0, 2)
  // Stickers add news, never repeat: the first one is the headline itself when it won, and the other two are dropped
  // only when the action or the line above already says them.
  const repeats = (text: string) =>
    (text === 'Draw not set' && next?.label === 'Set power use')
    || (text === 'Power not checked' && (next?.label === 'Check power' || subs.some((x) => x.startsWith('Energy has no machines'))))
    || (text === 'Power OK' && (say === p?.text || short > 0)) // "OK" beside a shortfall reads as a contradiction
    || text === 'Example bay' // the bay card's title says it
  const tags = h.stickers.slice(about ? 1 : 0).filter((s) => !repeats(s.text)).slice(0, 3)

  const spareList = read('modules:spares')
  const spares = Array.isArray(spareList) ? spareList.reduce((n: number, x) => n + (typeof x?.count === 'number' ? x.count : 1), 0) : 0
  const b = t.battery
  const noDraw = !!b && (b.kind === 'unknown' || (b.kind === 'self' && b.draw === 0))
  // when the verdict already names the riskiest battery, the Power row shows the other facts
  const aboutBatteries = !!b && !g?.tonight && (b.kind === 'tonight' || b.kind === 'soon')
  const batTone: Tone = !b || noDraw ? 'info' : b.kind === 'tonight' ? 'danger' : b.kind === 'soon' ? 'warn' : 'ok'
  const top = t.buy?.slice(0, 3) ?? []
  const runner = worstFirst(ms)[1]

  // The generator gets its own row once the player has set it: when it stops powering the store, and when it explodes.
  const gen: Row | null = g && (() => {
    const sp = g.storePower, ex = g.explodes
    const boom = ex === 'never' ? '' : ex === 'already' ? '; integrity is at 0' : `; explodes ${ex}`
    const row: Row = { key: 'gen', href: '#energy', icon: 'generator', name: 'Generator', facts: '', step: 'Check power' }
    if (sp === 'already') return { ...row, tone: 'danger', sticker: { text: 'Off', filled: true }, facts: `Too weak to power the store${boom}` }
    if (sp === 'never') return { ...row, tone: 'ok', figure: <Icon name="check" size={20} />, unit: 'holds', facts: 'Loses no integrity a night' }
    if (sp === 'tonight') return { ...row, tone: 'danger', sticker: { text: 'Stops', filled: true }, figure: 'Tonight', facts: `It stops powering the store${boom}` }
    const n = sp.replace(/\D+/g, '')
    return { ...row, figure: n, unit: 'nights', facts: `Until it stops powering the store${boom}` }
  })()
  const batSticker = !b ? undefined
    : b.kind === 'tonight' ? { text: 'Runs dry', filled: true }
    : b.kind === 'soon' ? { text: 'Soon' }
    : { text: 'OK' }

  const power: Row = { key: 'power', href: '#energy', icon: 'energy', name: 'Power', facts: 'No machines in Energy yet', step: 'Check power' }
  if (!b) {
    // nothing counted yet: the fine line says so, and the end shows the step
  } else if (noDraw && t.risk) {
    // what Energy can count without the missing draws; it repeats the verdict's first-dry figure, and the count says the rest
    const counted = ms.length - unknown.length
    Object.assign(power, { tone: 'info', figure: counted, unit: `of ${ms.length} counted`, figureTone: 'info' })
    power.facts = counted === 0 ? 'No power use set yet'
      : firstDry ? <><b>{nameOf(firstDry)}</b> first to run dry, {dryWhen}</>
      : 'No machine runs dry this week'
  } else if (aboutBatteries && t.risk) {
    Object.assign(power, { tone: batTone, sticker: batSticker, figure: t.risk.atRisk, unit: `of ${t.risk.machines} run dry` })
    power.facts = t.risk.runner && runner ? <>Next: <b>{nameOf(runner)}</b>, {t.risk.runner.text.toLowerCase()}</> : 'Within the next seven nights'
  } else {
    // Energy's all-clear under a short bay is Energy's count, not a second verdict: plain, not green
    const calm = short > 0 && batTone === 'ok'
    Object.assign(power, { tone: calm ? undefined : batTone, sticker: calm ? undefined : batSticker })
    power.figureTone = calm ? undefined : batTone
    if (b.kind === 'self') {
      power.figure = <Icon name="check" size={20} />
      power.unit = calm ? 'none dry' : 'all fed'
      power.facts = calm ? "By Energy's power use, no battery runs dry" : 'Every battery gets at least what it uses'
    } else if (b.kind === 'tonight') {
      power.figure = 'Tonight'
      power.facts = <><b>{nameOf(worst)}</b> runs dry</>
    } else {
      power.figure = b.nights ?? '—'
      power.unit = b.nights === 1 ? 'night' : 'nights'
      power.facts = <>Until <b>{nameOf(worst)}</b> runs dry</>
    }
  }

  const buy: Row = { key: 'buy', href: '#chemicals', icon: 'chemicals', name: 'To buy', facts: 'Nothing picked yet', step: 'Pick what to make' }
  if (t.buy && !t.buy.length) {
    Object.assign(buy, { tone: 'ok', sticker: { text: 'Stocked' }, figure: 0, unit: 'to buy', facts: 'You have everything your plan needs', step: 'Open the shopping list' })
  } else if (t.buy) {
    const more = t.buy.length - top.length
    Object.assign(buy, {
      tone: 'warn',
      figure: t.buy.length,
      unit: 'to buy',
      facts: top.map((r) => `${r.name} ${r.short.toLocaleString()} ${r.unit}`.trim()).join(', ') + (more > 0 ? ` and ${more} more` : ''),
      step: more > 0 ? `See all ${t.buy.length}` : 'Open the shopping list',
    })
  }

  const inv: Row = t.inventory ? {
    key: 'inv', href: '#inventory', icon: 'inventory', name: 'Inventory',
    figure: t.inventory.count.toLocaleString(),
    unit: t.inventory.count === 1 ? 'item' : 'items',
    facts: plural(t.inventory.lines, 'kind') + (t.inventory.value > 0 ? `, worth about ${money(t.inventory.value)}` : ''),
    step: 'See what you have',
  } : { key: 'inv', href: '#inventory', icon: 'inventory', name: 'Inventory', facts: 'Nothing added yet', step: 'Add items' }

  const mods: Row = spares > 0 ? {
    key: 'modules', href: '#modules', icon: 'modules', name: 'Modules',
    figure: spares.toLocaleString(),
    unit: 'spare',
    facts: 'Not on a machine yet',
    step: 'Place them',
  } : { key: 'modules', href: '#modules', icon: 'modules', name: 'Modules', facts: 'No spare modules', step: 'Plan your modules' }

  // One fixed order in every state, so spatial memory survives loading a save. Power and buying, the urgent ones, lead.
  const rows = [power, ...(gen ? [gen] : []), buy, inv, mods]

  return (
    <div className="tonight stack">
      <h2 className="visually-hidden">Tonight</h2>
      <section className={`win verdict is-wide tone-${tone}`} aria-labelledby="tonight-verdict">
        <div className="win-title">Before tonight</div>
        <div className="win-body">
          <h3 className="verdict-say" id="tonight-verdict">{say}</h3>
          {subs.length > 0 && <p className="verdict-sub">{subs.join(' ')}</p>}
          {tags.length > 0 && (
            <ul className="verdict-tags" aria-label="Also">
              {tags.map((st) => (
                <li key={st.text}><span className={`sticker tone-${st.tone}${st.filled ? ' is-filled' : ''}`}>{st.text}</span></li>
              ))}
            </ul>
          )}
          {empty ? (
            <div className="verdict-actions">
              <button type="button" className="primary tonight-go" onClick={openSaveLoader}>Load my save</button>
              <p className="fine">Read on this device. Nothing is uploaded.</p>
            </div>
          ) : next && (
            <div className="verdict-actions">
              <a className="primary tonight-go" href={next.href}>{next.label} <Icon name="arrow" size={16} /></a>
              {hint4next && <p className="fine">{hint4next}</p>}
            </div>
          )}
        </div>
      </section>

      <div className="split">
        <div className="stack">
          <section className="win" aria-labelledby="tonight-night">
            <h3 className="win-title" id="tonight-night">Your night</h3>
            <div className="win-body is-flush">
              <ul className="rows">
                {rows.map((r) => (
                  <li key={r.key}>
                    <a className={`row tonight-row${r.tone ? ` tone-${r.tone}` : ''}`} href={r.href}>
                      <span className="icon-plate"><Icon name={r.icon} /></span>
                      <span className="tonight-name">
                        {r.name}
                        {/* a row with a figure says its state in the figure's tone and words; the sticker is for rows without one */}
                        {r.sticker && r.figure === undefined && <span className={`sticker tone-${r.tone}${r.sticker.filled ? ' is-filled' : ''}`}>{r.sticker.text}</span>}
                      </span>
                      <span className="fine tonight-facts">{r.facts}</span>
                      {r.figure !== undefined ? (
                        <span className={`fig tonight-end${r.figureTone ? ` tone-${r.figureTone}` : ''}`}>
                          <b>{r.figure}</b> {r.unit}
                          <span className="visually-hidden">. {r.step}</span>
                        </span>
                      ) : r.href === next?.href ? (
                        // the verdict already offers this step: one of each per screen
                        <span className="visually-hidden">. {r.step}</span>
                      ) : (
                        <span className="tonight-end tonight-step">{r.step}</span>
                      )}
                      <Icon name="arrow" size={16} className="row-go" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {bp && hungry.length > 0 && (
            <section className="win tonight-short" aria-labelledby="tonight-short">
              <div className="win-title">
                <h3 id="tonight-short">What runs short</h3>
                <span className="win-meta tone-warn"><b>{bp.fed}</b> of {bp.need} kJ<span className="tonight-to"> to machines</span></span>
              </div>
              <div className="win-body is-flush">
                <ul className="rows" onPointerLeave={() => setHint(null)}>
                  {hungry.slice(0, ROWS_SHOWN).map((m) => (
                    <li key={m.uid} className="row tonight-short-row" onPointerEnter={() => setHint(m.uid)}>
                      <span className="swatch" style={vars({ '--swatch': m.color })} aria-hidden="true" />
                      <span className="tonight-short-name">{m.name}</span>
                      <span className="meter tone-warn" style={vars({ '--value': `${(m.fed / m.need) * 100}%` })} aria-hidden="true"><span /></span>
                      <span className="tonight-short-kj"><b>{m.fed}</b> of {m.need} kJ</span>
                      {'n' in m.nights ? (
                        <span className={`tonight-short-dry${m.nights.n <= 1 ? ' tone-danger' : m.nights.n <= SOON_NIGHTS ? ' tone-warn' : ''}`} title="Energy's count, from the power use set there">
                          {m.nights.n <= 1 ? <b>dry tonight</b> : <>dry in <b>{m.nights.n}</b> nights</>}
                        </span>
                      ) : (
                        <span className="tonight-short-dry is-none" title={m.nights.none}>
                          <span aria-hidden="true">—</span><span className="visually-hidden">{m.nights.none}</span>
                        </span>
                      )}
                    </li>
                  ))}
                  {hungry.length > ROWS_SHOWN && (
                    <li>
                      <a className="row tonight-more" href="#bay">
                        <span className="row-main">and {hungry.length - ROWS_SHOWN} more in Machine Bay</span>
                        <Icon name="arrow" size={16} className="row-go" />
                      </a>
                    </li>
                  )}
                </ul>
                {hungry.slice(0, ROWS_SHOWN).some((m) => !('n' in m.nights)) && (
                  <p className="fine tonight-short-foot">Nights are Energy's count; a dash means it has none for that machine.</p>
                )}
              </div>
            </section>
          )}
        </div>

        <aside className="split-aside">
          <BayPicture bay={bay} draw={t.draw} hint={hint} />
        </aside>
      </div>
    </div>
  )
}
