import { useState, type ReactNode } from 'react'
import { openSaveLoader } from '../../lib/save/open'
import { ago, headline, summarize } from './summary'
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

function Card({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  return (
    <section className="tonight-card">
      <h3>{href ? <a href={href}>{title}</a> : title}</h3>
      {children}
    </section>
  )
}

// Read once on mount: the shell remounts this tab after a save import, and tabs remount on every switch.
export default function Tonight() {
  const [t] = useState(() => summarize(get))
  const [now] = useState(() => Date.now())
  const top = t.buy?.slice(0, 3) ?? []
  const h = headline(t)

  return (
    <div className="tonight">
      <h2>Tonight</h2>
      <p className="muted">Your night at a glance. Each card opens its tool.</p>
      <section className="tonight-lead" aria-labelledby="tonight-verdict">
        <h3 id="tonight-verdict">{h.title}</h3>
        {h.stickers.length > 0 && (
          <ul className="tonight-stickers" aria-label="Warnings">
            {h.stickers.map((st) => (
              <li key={st.text}><span className={`sticker tone-${st.tone}${st.filled ? ' is-filled' : ''}`}>{st.text}</span></li>
            ))}
          </ul>
        )}
        {!t.save && (
          <p><button type="button" className="primary" onClick={openSaveLoader}>Load my save</button></p>
        )}
      </section>
      <div className="tonight-cards">
        <Card title="Your save">
          {t.save ? (
            <p>
              {t.save.fileName}, loaded {ago(t.save.at, now)}: {plural(t.save.items, 'item')}, {plural(t.save.bays, 'machine bay')}.
            </p>
          ) : (
            <p>Load your save to fill in your inventory and Machine Bay.</p>
          )}
          <p>
            <button type="button" onClick={openSaveLoader}>
              {t.save ? 'Load a newer save' : 'Load my save'}
            </button>
          </p>
        </Card>

        <Card title="To buy" href="#chemicals">
          {t.buy === null ? (
            <p>Nothing planned. <a href="#chemicals">Pick what to make in Chemicals.</a></p>
          ) : top.length === 0 ? (
            <p>You have everything your plan needs.</p>
          ) : (
            <>
              <ul className="tonight-list">
                {top.map((r) => <li key={r.name + r.unit}><strong>{r.short} {r.unit}</strong> {r.name}</li>)}
              </ul>
              {t.buy.length > top.length && <p className="muted">and {t.buy.length - top.length} more</p>}
            </>
          )}
        </Card>

        <Card title="Machine Bay" href="#bay">
          {t.bay ? (
            t.bay.example ? (
            <p>Showing the example bay. <a href="#bay">Load your save or lay out your own.</a></p>
          ) : (
            <p><strong className="tonight-big">{t.bay.kj} kJ</strong> a night from PowerBlocs in {t.bay.name}.</p>
          )
          ) : (
            <p>No bay yet. <a href="#bay">Lay out your Machine Bay.</a></p>
          )}
        </Card>

        <Card title="Batteries and generator" href="#energy">
          {t.battery ? (
            t.battery.kind === 'unknown' || (t.battery.kind === 'self' && t.battery.draw === 0) ? (
              // a 0 draw usually means "not filled in", so this is not an all-clear
              <p>Set how much power your machines use in <a href="#energy">Energy</a> to see what runs dry.</p>
            ) : t.battery.kind === 'self' ? (
              <p>Every battery gets at least what it uses.</p>
            ) : (
              <p className={t.battery.urgent ? 'tonight-urgent' : ''}>Riskiest: {t.battery.name}, {t.battery.text.toLowerCase()}.</p>
            )
          ) : (
            <p>No machines yet. <a href="#energy">Add them in Energy.</a></p>
          )}
          {t.generator && (
            <dl className="tonight-facts">
              <dt>Generator stops powering the store</dt>
              <dd>{t.generator.storePower}</dd>
              <dt>Generator explodes</dt>
              <dd>{t.generator.explodes}</dd>
            </dl>
          )}
        </Card>

        <Card title="Inventory" href="#inventory">
          {t.inventory ? (
            <p>
              {plural(t.inventory.count, 'item')} in {plural(t.inventory.lines, 'line')}
              {t.inventory.value > 0 && <>, worth about {money(t.inventory.value)}</>}.
            </p>
          ) : (
            <p>Empty. Load your save or <a href="#inventory">add items</a>.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
