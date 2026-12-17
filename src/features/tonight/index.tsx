import { useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import BayPicture from './BayPicture'
import { headline, summarize, type Tone } from './summary'
import './tonight.css'

const get = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : one + 's'}`
const read = (key: string): unknown => {
  try {
    return JSON.parse(get(key) ?? 'null')
  } catch {
    return null
  }
}
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

/** One line of "Your night". tone colours the icon, sticker and figure together; the sticker says the state in words. */
type Row = {
  key: string
  href: string
  icon: IconName
  name: string
  tone?: Tone
  sticker?: { text: string; filled?: boolean }
  /** Fine print under the name: one line of facts (Power adds a second for the generator). */
  facts: ReactNode
  /** The answer at the right. Without one, the row shows its next step there instead. */
  figure?: ReactNode
  /** The figure's own colour when it differs from the row's (a battery figure in a generator warning). */
  figureTone?: Tone
  unit?: string
  /** What following the row does; always part of the link's name. */
  step: string
}

// 'tonight' and 'already' are the urgent generator answers; 'never' is the all-clear.
const genTone = (text: string) => (text === 'tonight' || text === 'already' ? 'tone-danger' : text === 'never' ? 'tone-ok' : undefined)

// Read once on mount: the shell remounts this tab after a save import, and tabs remount on every switch.
export default function Tonight() {
  const [t] = useState(() => summarize(get))
  const h = headline(t)
  // The save already filled the bay, so the fallback step is to pull power from it (Energy's first button does that).
  const fromBay = h.next?.label === 'Add your machines' && !!t.bay && !t.bay.example
  const title = fromBay ? 'No warnings yet. Check power from your bay to be sure.' : h.title
  const next = fromBay ? { label: 'Check power', href: '#energy' } : h.next
  const spareList = read('modules:spares')
  const spares = Array.isArray(spareList) ? spareList.reduce((n: number, p) => n + (typeof p?.count === 'number' ? p.count : 1), 0) : 0
  const b = t.battery
  const noDraw = !!b && (b.kind === 'unknown' || (b.kind === 'self' && b.draw === 0))
  // when the verdict already names the riskiest battery, the Power row shows the other facts
  const aboutBatteries = !!b && !t.generator?.tonight && (b.kind === 'tonight' || b.kind === 'soon')
  const batTone: Tone = !b || noDraw ? 'info' : b.kind === 'tonight' ? 'danger' : b.kind === 'soon' ? 'warn' : 'ok'
  const top = t.buy?.slice(0, 3) ?? []

  const g = t.generator
  const gen = g && (
    <span className="tonight-fact">
      Generator stops powering store: <b className={genTone(g.storePower)}>{g.storePower}</b>, explodes: <b className={genTone(g.explodes)}>{g.explodes}</b>
    </span>
  )
  // a generator that stops tonight outranks any battery state
  const genAlarm = g?.tonight ? { tone: 'danger' as const, sticker: { text: g.storePower === 'already' ? 'Generator off' : 'Stops tonight', filled: true } } : null
  const batSticker = !b ? undefined
    : b.kind === 'tonight' ? { text: 'Runs dry', filled: true }
    : b.kind === 'soon' ? { text: 'Soon' }
    : { text: 'OK' }

  const power: Row = { key: 'power', href: '#energy', icon: 'energy', name: 'Power', facts: gen, step: 'Check power' }
  if (!b) {
    // same rule as the verdict's "Power not checked" sticker: only once there is something to check
    Object.assign(power, genAlarm ?? (t.save || t.bay ? { tone: 'info', sticker: { text: 'Not checked' } } : {}))
    power.facts = <><span className="tonight-fact">No machines in Energy yet</span>{gen}</>
  } else if (noDraw) {
    Object.assign(power, genAlarm ?? { tone: 'info', sticker: { text: "Can't tell" } })
    Object.assign(power, { figure: '?', figureTone: 'info', unit: 'draw not set', step: 'Set power use' })
    power.facts = <><span className="tonight-fact">{t.power?.text}</span>{gen}</>
  } else if (aboutBatteries && t.risk) {
    Object.assign(power, { tone: batTone, sticker: batSticker, figure: t.risk.atRisk, unit: `of ${t.risk.machines}` })
    power.facts = (
      <>
        <span className="tonight-fact">
          {t.risk.atRisk} of {t.risk.machines} {t.risk.machines === 1 ? 'battery' : 'batteries'} run dry this week
          {t.risk.runner && <>. Next: <b>{t.risk.runner.name}</b>, {t.risk.runner.text.toLowerCase()}</>}
        </span>
        {gen}
      </>
    )
  } else {
    Object.assign(power, genAlarm ?? { tone: batTone, sticker: batSticker })
    power.figureTone = batTone
    if (b.kind === 'self') {
      power.figure = <Icon name="check" size={24} />
      power.facts = <><span className="tonight-fact">Every battery gets at least what it uses</span>{gen}</>
    } else if (b.kind === 'tonight') {
      power.figure = 'Tonight'
      power.facts = <><span className="tonight-fact"><b>{b.name}</b> runs dry</span>{gen}</>
    } else {
      power.figure = b.nights ?? '?'
      power.unit = b.nights === 1 ? 'night' : 'nights'
      power.facts = <><span className="tonight-fact">Until <b>{b.name}</b> runs dry</span>{gen}</>
    }
  }

  const buy: Row = { key: 'buy', href: '#chemicals', icon: 'chemicals', name: 'To buy', facts: 'Nothing picked yet', step: 'Pick what to make' }
  if (t.buy && !t.buy.length) {
    Object.assign(buy, { tone: 'ok', sticker: { text: 'Stocked' }, figure: 0, unit: 'to buy', facts: 'You have everything your plan needs', step: 'Open the shopping list' })
  } else if (t.buy) {
    const more = t.buy.length - top.length
    Object.assign(buy, {
      tone: 'warn',
      sticker: { text: 'Missing' },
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
    unit: spares === 1 ? 'spare module' : 'spare modules',
    facts: 'Not on a machine yet',
    step: 'Place them',
  } : { key: 'modules', href: '#modules', icon: 'modules', name: 'Modules', facts: 'No spare modules', step: 'Plan your modules' }

  // One fixed order in every state, so spatial memory survives loading a save. Power and buying, the urgent ones, lead.
  const rows = [power, buy, inv, mods]

  return (
    <div className="tonight split" style={{ ['--aside' as string]: '340px' }}>
      <h2 className="visually-hidden">Tonight</h2>
      <div className="stack">
        <section className={`win verdict tone-${h.tone}`} aria-labelledby="tonight-verdict">
          <div className="win-title">Before tonight</div>
          <div className="win-body">
            <h3 className="verdict-say" id="tonight-verdict">{title}</h3>
            {h.stickers.length > 0 && (
              <ul className="verdict-tags" aria-label="Status">
                {h.stickers.map((st) => (
                  <li key={st.text}><span className={`sticker tone-${st.tone}${st.filled ? ' is-filled' : ''}`}>{st.text}</span></li>
                ))}
              </ul>
            )}
            {(next || !t.save) && (
              <div className="verdict-actions">
                {next && <a className="primary tonight-go" href={next.href}>{next.label} <Icon name="arrow" size={16} /></a>}
                {!t.save && (
                  <>
                    <button type="button" className={next ? 'tonight-go' : 'primary tonight-go'} onClick={openSaveLoader}>Load my save</button>
                    <p className="fine">Fills in your inventory and Machine Bay from the game. Nothing leaves your device.</p>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="win" aria-labelledby="tonight-night">
          <h3 className="win-title" id="tonight-night">Your night</h3>
          <div className="win-body is-flush">
            <ul className="rows">
              {rows.map((r) => (
                <li key={r.key}>
                  <a className={`row tonight-row${r.tone ? ` tone-${r.tone}` : ''}`} href={r.href}>
                    <span className="tonight-icon"><Icon name={r.icon} /></span>
                    <span className="row-main">
                      <span className="tonight-name">
                        {r.name}
                        {r.sticker && <span className={`sticker tone-${r.tone}${r.sticker.filled ? ' is-filled' : ''}`}>{r.sticker.text}</span>}
                      </span>
                      <span className="fine tonight-facts">{r.facts}</span>
                    </span>
                    {r.figure !== undefined ? (
                      <span className={`row-end${r.figureTone ? ` tone-${r.figureTone}` : ''}`}>
                        <b className="tonight-fig">{r.figure}</b>
                        {r.unit && <span className="fine">{r.unit}</span>}
                        <span className="visually-hidden">. {r.step}</span>
                      </span>
                    ) : (
                      <span className="row-end tonight-step">{r.step}</span>
                    )}
                    <span className="tonight-arrow"><Icon name="arrow" size={16} /></span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <aside className="split-aside">
        <BayPicture get={get} draw={t.draw} />
      </aside>
    </div>
  )
}
