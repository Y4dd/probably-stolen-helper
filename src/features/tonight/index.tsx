import { useId, useState, type ReactNode } from 'react'
import { openSaveLoader } from '../../lib/save/open'
import { ago, headline, summarize, type Tone } from './summary'
import './tonight.css'

const get = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : one + 's'}`
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

type FigTone = Tone | 'none'

/** A game window whose key number is a big coloured figure. figure null = empty state: a dash and the next step. */
function Card({ title, href, figure, tone, unit, children }: {
  title: string
  href: string
  figure: string | number | null
  tone: FigTone
  unit: ReactNode
  children?: ReactNode
}) {
  const id = useId()
  return (
    <section className={`win tonight-card fig-${figure === null ? 'none' : tone}`} aria-labelledby={id}>
      <h3 className="win-title" id={id}>
        <a href={href}>{title}</a>
        <span className="win-meta" aria-hidden="true">›</span>
      </h3>
      <div className="win-body">
        <p className="tonight-fig">
          <span className="big-num">{figure === null ? '—' : typeof figure === 'number' ? figure.toLocaleString() : figure}</span>
          <span className="tonight-unit">{unit}</span>
        </p>
        {children}
      </div>
    </section>
  )
}

const Step = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="tonight-step" href={href}>{children} <span aria-hidden="true">→</span></a>
)

// 'tonight' and 'now' are the urgent generator answers; 'never' is the all-clear.
const genTone = (text: string) => (text === 'tonight' || text === 'now' ? 'danger' : text === 'never' ? 'ok' : '')

// Read once on mount: the shell remounts this tab after a save import, and tabs remount on every switch.
export default function Tonight() {
  const [t] = useState(() => summarize(get))
  const [now] = useState(() => Date.now())
  const top = t.buy?.slice(0, 3) ?? []
  const h = headline(t)
  const b = t.battery
  const noDraw = b && (b.kind === 'unknown' || (b.kind === 'self' && b.draw === 0))

  return (
    <div className="tonight">
      <h2 className="visually-hidden">Tonight</h2>
      <section className={`win tonight-verdict tone-${h.tone}`} aria-labelledby="tonight-verdict">
        <div className="win-title">
          <span>Before tonight</span>
          <span className="win-meta">{t.save ? `Save loaded ${ago(t.save.at, now)}` : 'No save loaded'}</span>
        </div>
        <div className="win-body">
          <h3 id="tonight-verdict">{h.title}</h3>
          {h.stickers.length > 0 && (
            <ul className="tonight-stickers" aria-label="Status">
              {h.stickers.map((st) => (
                <li key={st.text}><span className={`sticker tone-${st.tone}${st.filled ? ' is-filled' : ''}`}>{st.text}</span></li>
              ))}
            </ul>
          )}
          {h.next ? (
            <div className="tonight-actions">
              <a className="tonight-go" href={h.next.href}>{h.next.label} <span aria-hidden="true">→</span></a>
            </div>
          ) : !t.save && (
            <div className="tonight-actions">
              <button type="button" className="primary" onClick={openSaveLoader}>Load my save</button>
              <p className="muted">Fills in your inventory, Machine Bay and batteries from the game. Nothing leaves your device.</p>
            </div>
          )}
        </div>
        {(t.save || h.next) && (
          <div className="tonight-save">
            {t.save
              ? <p><strong>{t.save.fileName}</strong>: {plural(t.save.items, 'item')}, {plural(t.save.bays, 'machine bay')}</p>
              : <p>No save loaded. Your save fills in your inventory, bay and batteries.</p>}
            <button type="button" onClick={openSaveLoader}>{t.save ? 'Load a newer save' : 'Load my save'}</button>
          </div>
        )}
      </section>

      <div className="tonight-cards">
        {t.buy === null ? (
          <Card title="To buy" href="#chemicals" figure={null} tone="none" unit="nothing planned">
            <Step href="#chemicals">Pick what to cook</Step>
          </Card>
        ) : top.length === 0 ? (
          <Card title="To buy" href="#chemicals" figure={0} tone="ok" unit="to buy: you have everything your plan needs" />
        ) : (
          <Card title="To buy" href="#chemicals" figure={t.buy.length} tone="warn" unit={t.buy.length === 1 ? 'thing to buy' : 'things to buy'}>
            <ul className="tonight-rows">
              {top.map((r) => <li key={r.name + r.unit}><span>{r.name}</span><b>{r.short} {r.unit}</b></li>)}
            </ul>
            {t.buy.length > top.length && <Step href="#chemicals">and {t.buy.length - top.length} more</Step>}
          </Card>
        )}

        {!t.bay ? (
          <Card title="Machine Bay" href="#bay" figure={null} tone="none" unit="no bay yet">
            <Step href="#bay">Lay out your Machine Bay</Step>
          </Card>
        ) : t.bay.example ? (
          <Card title="Machine Bay" href="#bay" figure={t.bay.kj} tone="info" unit="kJ a night in the example bay">
            <Step href="#bay">Lay out your own</Step>
          </Card>
        ) : (
          <Card title="Machine Bay" href="#bay" figure={t.bay.kj} tone="ok" unit="kJ a night from PowerBlocs">
            <p className="muted">{t.bay.name}</p>
          </Card>
        )}

        <Card
          title="Batteries and generator"
          href="#energy"
          figure={!b ? null : noDraw ? '?' : b.kind === 'self' ? 'OK' : b.kind === 'tonight' ? 'Tonight' : b.nights}
          tone={!b || noDraw ? 'info' : b.kind === 'tonight' ? 'danger' : b.kind === 'soon' ? 'warn' : 'ok'}
          unit={
            !b ? 'no machines yet'
            : noDraw ? 'draw not set'
            : b.kind === 'self' ? 'every battery gets at least what it uses'
            : b.kind === 'tonight' ? <><b>{b.name}</b> runs dry</>
            : <>{b.nights === 1 ? 'night' : 'nights'} until <b>{b.name}</b> runs dry</>
          }
        >
          {!b ? <Step href="#energy">Add your machines</Step> : noDraw && <Step href="#energy">Set how much power they use</Step>}
          {t.generator && (
            <dl className="tonight-facts">
              <dt>Generator stops powering store</dt>
              <dd className={genTone(t.generator.storePower)}>{t.generator.storePower}</dd>
              <dt>Generator explodes</dt>
              <dd className={genTone(t.generator.explodes)}>{t.generator.explodes}</dd>
            </dl>
          )}
        </Card>

        {t.inventory ? (
          <Card title="Inventory" href="#inventory" figure={t.inventory.count} tone="info" unit={`${t.inventory.count === 1 ? 'item' : 'items'} in ${plural(t.inventory.lines, 'line')}`}>
            {t.inventory.value > 0 && <p className="muted">Worth about {money(t.inventory.value)}</p>}
          </Card>
        ) : (
          <Card title="Inventory" href="#inventory" figure={null} tone="none" unit="empty">
            <Step href="#inventory">Add items</Step>
          </Card>
        )}
      </div>
    </div>
  )
}
