// Whole-shop view: every machine from the save, ranked, each with a goal; then one plan that shares all modules out.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import { SHOP_KEY, type Shop } from '../../lib/save/apply'
import { TRAITS, TYPE_COLOR } from './data'
import { BayGrid, BayKey } from './parts'
import { KEYS, nameOf, signed, STAT, typeColor } from './helpers'
import { defaultGoal, machineInfo, modeOf, ordered, planShop, type Mode, type ShopPrefs, type ShopResult } from './shopPlan'

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: 'plan', label: 'Plan', help: 'Gives and takes modules' },
  { id: 'keep', label: 'Keep as is', help: 'Not touched: its modules stay put.' },
  { id: 'empty', label: 'Empty it', help: 'Its modules go to the other machines.' },
]
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** `switcher` is the page's One machine / Whole shop control: it shares a toolbar with this view's one action. */
export default function ShopView({ switcher }: { switcher: ReactNode }) {
  const [shop] = useLocalStorage<Shop | null>(SHOP_KEY, null)
  const [prefs, setPrefs] = useLocalStorage<ShopPrefs>('modules:shopPrefs', { order: [], mode: {}, goal: {} })
  const [result, setResult] = useState<ShopResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [how, setHow] = useState(false)
  const [moved, setMoved] = useState<string | null>(null)

  if (!shop?.machines?.length)
    return (
      <>
        <div className="toolbar">{switcher}</div>
        <section className="win" aria-labelledby="shop-h">
          <h3 className="win-title" id="shop-h">Whole shop</h3>
          <div className="win-body">
            <div className="empty">
              <p>No machines loaded yet</p>
              <p className="muted">Load your save and press "Load every machine's modules". One plan then shares all your modules, spares included, across your machines.</p>
              <button type="button" onClick={openSaveLoader}>Load my save</button>
            </div>
          </div>
        </section>
      </>
    )

  const list = ordered(shop, prefs)
  const change = (p: Partial<ShopPrefs>) => {
    setPrefs({ ...prefs, order: list.map((m) => m.key), ...p })
    setResult(null)
  }
  const move = (i: number, d: number) => {
    const order = list.map((m) => m.key)
    ;[order[i], order[i + d]] = [order[i + d], order[i]]
    change({ order })
    // the moved row flashes, and the key press that moved it stays on the same machine
    const key = list[i].key
    setMoved(key)
    requestAnimationFrame(() => {
      const [up, down] = [...document.querySelectorAll<HTMLButtonElement>('.shop-order button')].filter((b) => b.dataset.machine === key)
      ;(d < 0 ? [up, down] : [down, up]).find((b) => b && !b.disabled)?.focus()
    })
  }
  const run = () => {
    setBusy(true)
    // let the button show "Planning…" before the search blocks the page for a moment
    setTimeout(() => {
      setResult(planShop(shop, prefs))
      setBusy(false)
    }, 30)
  }
  const plan = (key: string) => result?.plans.find((p) => p.machine.key === key)
  const spares = shop.spares?.length ?? 0
  const moves = result?.plans.reduce((n, p) => n + p.moveIn.length, 0) ?? 0
  const touched = result?.plans.filter((p) => p.moveIn.length + p.takeOut.length > 0).length ?? 0
  const scope = `${plural(list.length, 'machine')}, ${plural(spares, 'spare')}`
  const go = (
    <button type="button" className="primary" onClick={run} disabled={busy}>
      {busy ? 'Planning…' : result ? 'Plan again' : 'Plan my shop'}
    </button>
  )

  return (
    <>
      <div className="toolbar">
        {switcher}
        <div className="toolbar-end">
          <button type="button" className="quiet" aria-expanded={how} aria-controls="shop-how" onClick={() => setHow(!how)}>How sharing works</button>
          <span className="shop-go">{go}</span>
        </div>
      </div>
      {how && (
        <div className="callout shop-how" id="shop-how">
          <p>Free to move: modules in machines set to Plan or Empty it, plus your {plural(spares, 'spare')}.</p>
          <p>Machines set to Max it or Up to pick first, in rank order; the rest take turns.</p>
          <p>Machine-only modules stay where they are.</p>
        </div>
      )}
      <section className="win" aria-labelledby="shop-h">
        <h3 className="win-title" id="shop-h">
          Whole shop
          <span className="win-meta">{scope}</span>
        </h3>
        <div className="win-body is-flush shop">
          <div className="shop-status" role="status">
            {result && (
              <div className={`callout shop-done ${moves ? 'tone-ok' : ''}`}>
                <p>
                  <b>{moves ? `Plan ready: bring in ${plural(moves, 'module')} across ${plural(touched, 'machine')}.` : 'Nothing to move: these goals are already met as well as your modules allow.'}</b>{' '}
                  {moves > 0 && 'The steps are under each machine.'}
                </p>
                {result.unused.length > 0 && (
                  <p className="fine">
                    Not used anywhere: {result.unused.map((u) => `${nameOf(u.piece)} (now in ${u.from})`).join(', ')}. They don't fit or would lower a goal.
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="shop-row shop-cols label" aria-hidden="true">
            <span className="shop-rank">#</span>
            <span className="shop-name">Machine</span>
            <span className="shop-mode">What to do</span>
            <span className="shop-order">Rank</span>
          </div>
          <ol className="rows">
            {list.map((m, i) => {
              const info = machineInfo(m)
              const mode = modeOf(m, prefs)
              const goal = prefs.goal[m.key] ?? defaultGoal(info)
              const amount = prefs.amount?.[m.key] ?? 'share'
              const pl = plan(m.key)
              return (
                <li key={m.key} className={`shop-machine is-${mode} ${moved === m.key ? 'is-moved' : ''}`} onAnimationEnd={() => setMoved(null)}>
                  <div className="shop-row">
                    <span className="shop-rank">{i + 1}</span>
                    <span className="shop-name">
                      <b>{m.name}</b> <span className="fine">{plural(m.pieces.length, 'module')}</span>
                    </span>
                    {info && (
                      <div className="shop-mode">
                        <span className="label">What to do</span>
                        <div className="seg" role="group" aria-label={`What to do with ${m.name}`}>
                          {MODES.map((x) => (
                            <button key={x.id} type="button" aria-pressed={mode === x.id} title={x.help} onClick={() => change({ mode: { ...prefs.mode, [m.key]: x.id } })}>
                              {x.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {mode === 'plan' && pl && (
                      <p className="shop-note shop-verdict">
                        {pl.moveIn.length > 0 && <span className="sticker tone-ok">Bring in {pl.moveIn.length}</span>}
                        {pl.takeOut.length > 0 && <span className="sticker tone-warn">Take out {pl.takeOut.length}</span>}
                        {!pl.moveIn.length && !pl.takeOut.length && <span className="sticker tone-plain">No changes</span>}
                      </p>
                    )}
                    {mode === 'plan' ? (
                      <div className="shop-plan">
                        <div className="shop-goal">
                          <span className="label">Goal</span>
                          <div className="seg" role="group" aria-label={`Goal for ${m.name}`}>
                            {KEYS.filter((k) => info!.weight[k] > 0).map((k) => (
                              <button key={k} type="button" aria-pressed={goal === k} style={{ '--chip': TYPE_COLOR[k], '--chip-ink': 'var(--ink)' } as CSSProperties} onClick={() => change({ goal: { ...prefs.goal, [m.key]: k } })}>
                                <i className="mod-dot" aria-hidden="true" />
                                {STAT[k]}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="shop-share">
                          <span className="label">Share</span>
                          <div className="seg" role="group" aria-label={`How much ${m.name} gets`}>
                            <button type="button" aria-pressed={amount === 'share'} title="Takes turns with the other machines" onClick={() => change({ amount: { ...prefs.amount, [m.key]: 'share' } })}>Share</button>
                            <button type="button" aria-pressed={amount === 'max'} title="Picks before the sharing machines, as much as helps" onClick={() => change({ amount: { ...prefs.amount, [m.key]: 'max' } })}>Max it</button>
                            <label className={`shop-upto ${typeof amount === 'number' ? 'is-on' : ''}`} title="Picks first, but stops at this figure">
                              Up to
                              <input
                                type="number" min={1} max={999} inputMode="numeric" placeholder="100"
                                value={typeof amount === 'number' ? amount : ''}
                                aria-label={`Target ${STAT[goal]} for ${m.name}`}
                                onChange={(e) => change({ amount: { ...prefs.amount, [m.key]: e.target.value ? Math.max(1, Number(e.target.value)) : 'share' } })}
                              />
                              %
                            </label>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="fine shop-note">{info ? MODES.find((x) => x.id === mode)!.help : 'This helper has no data for this machine yet, so it is kept as it is.'}</p>
                    )}
                    <span className="shop-order">
                      <button type="button" className="icon quiet is-up" data-machine={m.key} aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevron" size={18} /></button>
                      <button type="button" className="icon quiet" data-machine={m.key} aria-label={`Move ${m.name} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><Icon name="chevron" size={18} /></button>
                    </span>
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
                                <span className="fine">now {signed(pl.before[k])}%</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                        {typeof amount === 'number' && pl.mode === 'plan' && pl.layout.total[pl.goal] < amount && (
                          <p className="callout tone-warn">Can't reach {amount}% {STAT[pl.goal]} with the modules left over: this gets {signed(pl.layout.total[pl.goal])}%. Rank it higher or set machines above it to Share.</p>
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
                                    {mv.piece.traits.length > 0 && ` (${mv.piece.traits.map((t) => TRAITS.find((x) => x.id === t)?.name ?? t).join(', ')})`}{' '}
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
                        {pl.mode === 'plan' && !pl.moveIn.length && !pl.takeOut.length && <p className="fine">No changes: keep it as it is.</p>}
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </section>
      <div className="action-bar">
        <span className="fine">{scope}</span>
        {go}
      </div>
    </>
  )
}
