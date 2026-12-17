import { Fragment, useId, useState, type ReactNode } from 'react'
import { openSaveLoader } from '../../lib/save/open'
import { ago, byUrgency, headline, summarize, type Tone } from './summary'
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

const Arrow = () => (
  <svg className="tonight-arrow" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const Step = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="tonight-step" href={href}>{children} <Arrow /></a>
)

/** A game window tinted by its tone. With a figure: a big coloured number and its unit. Without: an empty card. */
function Card({ title, href, tone, figure, unit, children }: {
  title: string
  href: string
  tone: Tone
  figure?: string | number
  unit?: ReactNode
  children?: ReactNode
}) {
  const id = useId()
  return (
    <section className={`win tonight-card tone-${tone}${figure === undefined ? ' is-empty' : ''}`} aria-labelledby={id}>
      <h3 className="win-title" id={id}><a href={href}>{title}</a></h3>
      <div className="win-body">
        {figure !== undefined && (
          <p className="tonight-fig">
            <span className="big-num">{typeof figure === 'number' ? figure.toLocaleString() : figure}</span>
            <span className="tonight-unit">{unit}</span>
          </p>
        )}
        {children}
      </div>
    </section>
  )
}

// 'tonight' and 'already' are the urgent generator answers; 'never' is the all-clear.
const genTone = (text: string) => (text === 'tonight' || text === 'already' ? 'danger' : text === 'never' ? 'ok' : '')

// Read once on mount: the shell remounts this tab after a save import, and tabs remount on every switch.
export default function Tonight() {
  const [t] = useState(() => summarize(get))
  const [now] = useState(() => Date.now())
  const top = t.buy?.slice(0, 3) ?? []
  const h = headline(t)
  const b = t.battery
  const noDraw = b && (b.kind === 'unknown' || (b.kind === 'self' && b.draw === 0))
  // when the verdict already names the riskiest battery, the Power card shows the other facts
  const aboutBatteries = !!b && !t.generator?.tonight && (b.kind === 'tonight' || b.kind === 'soon')
  const batTone: Tone = !b || noDraw ? 'info' : b.kind === 'tonight' ? 'danger' : b.kind === 'soon' ? 'warn' : 'ok'

  const gen = t.generator && (
    <dl className="tonight-facts">
      <dt>Generator stops powering store</dt>
      <dd className={genTone(t.generator.storePower)}>{t.generator.storePower}</dd>
      <dt>Generator explodes</dt>
      <dd className={genTone(t.generator.explodes)}>{t.generator.explodes}</dd>
    </dl>
  )

  const cards: { key: string; tone: Tone; empty: boolean; node: ReactNode }[] = [
    t.buy === null ? {
      key: 'buy', tone: 'info', empty: true,
      node: <Card title="To buy" href="#chemicals" tone="info"><Step href="#chemicals">Pick what to cook</Step></Card>,
    } : top.length === 0 ? {
      key: 'buy', tone: 'ok', empty: false,
      node: <Card title="To buy" href="#chemicals" tone="ok" figure={0} unit="to buy: you have everything your plan needs" />,
    } : {
      key: 'buy', tone: 'warn', empty: false,
      node: (
        <Card title="To buy" href="#chemicals" tone="warn" figure={t.buy.length} unit={t.buy.length === 1 ? 'thing to buy' : 'things to buy'}>
          <ul className="tonight-rows">
            {top.map((r) => <li key={r.name + r.unit}><span>{r.name}</span><b>{r.short} {r.unit}</b></li>)}
          </ul>
          <Step href="#chemicals">{t.buy.length > top.length ? `See all ${t.buy.length}` : 'Open the shopping list'}</Step>
        </Card>
      ),
    },

    !t.bay ? {
      key: 'bay', tone: 'info', empty: true,
      node: <Card title="Machine Bay" href="#bay" tone="info"><Step href="#bay">Lay out your Machine Bay</Step></Card>,
    } : t.bay.example ? {
      key: 'bay', tone: 'info', empty: false,
      node: (
        <Card title="Machine Bay" href="#bay" tone="info" figure={t.bay.kj} unit="kJ a night in the example bay">
          <Step href="#bay">Lay out your own</Step>
        </Card>
      ),
    } : (() => {
      const kj = t.bay.kj, draw = t.draw
      const tone: Tone = draw === null || kj >= draw ? 'ok' : 'warn'
      return {
        key: 'bay', tone, empty: false,
        node: (
          <Card title="Machine Bay" href="#bay" tone={tone} figure={kj} unit={<>kJ a night from PowerBlocs in <b>{t.bay.name}</b></>}>
            {draw !== null && (
              <div className={`tonight-scale tone-${tone}`}>
                <div className="tonight-bar" aria-hidden="true"><span style={{ width: `${draw > 0 ? Math.min(100, (kj / draw) * 100) : 100}%` }} /></div>
                <p>{kj >= draw ? 'Covers' : 'Short of'} your machines' <b>{draw.toLocaleString()} kJ</b> draw</p>
              </div>
            )}
          </Card>
        ),
      }
    })(),

    !b ? {
      key: 'power', tone: 'info', empty: true,
      node: <Card title="Power" href="#energy" tone="info"><Step href="#energy">Add your machines</Step>{gen}</Card>,
    } : noDraw ? {
      key: 'power', tone: t.generator?.tonight ? 'danger' : 'info', empty: false,
      node: (
        <Card title="Power" href="#energy" tone={t.generator?.tonight ? 'danger' : 'info'} figure="?" unit="draw not set">
          {gen}
          <Step href="#energy">Set how much power they use</Step>
        </Card>
      ),
    } : aboutBatteries && t.risk ? {
      key: 'power', tone: batTone, empty: false,
      node: (
        <Card title="Power" href="#energy" tone={batTone} figure={t.risk.atRisk} unit={`of ${t.risk.machines} ${t.risk.machines === 1 ? 'battery' : 'batteries'} run dry this week`}>
          {t.risk.runner && (
            <dl className="tonight-facts">
              <dt>Next: {t.risk.runner.name}</dt>
              <dd>{t.risk.runner.text}</dd>
            </dl>
          )}
          {gen}
          <Step href="#energy">See your batteries</Step>
        </Card>
      ),
    } : {
      key: 'power', tone: t.generator?.tonight ? 'danger' : batTone, empty: false,
      node: (
        <Card
          title="Power"
          href="#energy"
          tone={t.generator?.tonight ? 'danger' : batTone}
          figure={b.kind === 'self' ? 'OK' : b.kind === 'tonight' ? 'Tonight' : b.nights ?? '?'}
          unit={
            b.kind === 'self' ? 'every battery gets at least what it uses'
            : b.kind === 'tonight' ? <><b>{b.name}</b> runs dry</>
            : <>{b.nights === 1 ? 'night' : 'nights'} until <b>{b.name}</b> runs dry</>
          }
        >
          {gen}
          {(b.urgent || t.generator?.tonight) && <Step href="#energy">Open Energy</Step>}
        </Card>
      ),
    },

    t.inventory ? {
      key: 'inv', tone: 'info', empty: false,
      node: (
        <Card title="Inventory" href="#inventory" tone="info" figure={t.inventory.count}
          unit={`${t.inventory.count === 1 ? 'item' : 'items'}, ${plural(t.inventory.lines, 'kind')}`}>
          {t.inventory.value > 0 && <p className="muted">Worth about {money(t.inventory.value)}</p>}
          <Step href="#inventory">See what you have</Step>
        </Card>
      ),
    } : {
      key: 'inv', tone: 'info', empty: true,
      node: <Card title="Inventory" href="#inventory" tone="info"><Step href="#inventory">Add items</Step></Card>,
    },
  ]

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
          {(h.next || !t.save) && (
            <div className="tonight-actions">
              {h.next && <a className="primary tonight-go" href={h.next.href}>{h.next.label} <Arrow /></a>}
              {!t.save && (
                <>
                  <button type="button" className={h.next ? 'tonight-go' : 'primary tonight-go'} onClick={openSaveLoader}>Load my save</button>
                  <p className="muted">Fills in your inventory, Machine Bay and batteries from the game. Nothing leaves your device.</p>
                </>
              )}
            </div>
          )}
        </div>
        {t.save && (
          <div className="tonight-save">
            <p><strong>{t.save.fileName}</strong>: {plural(t.save.items, 'item')}, {plural(t.save.bays, 'machine bay')}</p>
            <button type="button" onClick={openSaveLoader}>Load a newer save</button>
          </div>
        )}
      </section>

      <div className="tonight-cards">
        {byUrgency(cards).map((c) => <Fragment key={c.key}>{c.node}</Fragment>)}
      </div>
    </div>
  )
}
