// Whole-shop view: every machine from the save, ranked, each with a goal; then one plan that shares all modules out.
import { useState, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { SHOP_KEY, type Shop } from '../../lib/save/apply'
import { TRAITS, TYPE_COLOR } from './data'
import { BayGrid } from './parts'
import { KEYS, nameOf, signed, STAT, typeColor } from './helpers'
import { defaultGoal, machineInfo, modeOf, ordered, planShop, type Mode, type ShopPrefs, type ShopResult } from './shopPlan'

function Chevron({ up }: { up?: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d={up ? 'M2.5 7.5 6 4l3.5 3.5' : 'M2.5 4.5 6 8l3.5-3.5'} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: 'plan', label: 'Plan', help: 'Gives and takes modules' },
  { id: 'keep', label: 'Keep as is', help: 'Not touched' },
  { id: 'empty', label: 'Empty it', help: 'Its modules go to the others' },
]

export default function ShopView() {
  const [shop] = useLocalStorage<Shop | null>(SHOP_KEY, null)
  const [prefs, setPrefs] = useLocalStorage<ShopPrefs>('modules:shopPrefs', { order: [], mode: {}, goal: {} })
  const [result, setResult] = useState<ShopResult | null>(null)
  const [busy, setBusy] = useState(false)

  if (!shop?.machines?.length)
    return (
      <p className="mod-empty">
        Open Load my save at the top and press "Load every machine's modules". This view then shares all your modules,
        spares included, across your machines.
      </p>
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

  return (
    <div className="shop">
      <p className="mod-fine">
        Free to move: modules in machines set to Plan or Empty it, plus your {spares} spare{spares === 1 ? '' : 's'}. Machines set
        to Max it or Up to pick first, in rank order; the rest take turns. Machine-only modules stay where they are.
      </p>
      <p>
        <button type="button" className="primary" onClick={run} disabled={busy}>
          {busy ? 'Planning…' : result ? 'Plan again' : 'Plan my shop'}
        </button>
      </p>
      {result && result.unused.length > 0 && (
        <p className="mod-note">
          Not used anywhere: {result.unused.map((u) => `${nameOf(u.piece)} (now in ${u.from})`).join(', ')}. They don't fit or would lower a goal.
        </p>
      )}
      <ol className="shop-list">
        {list.map((m, i) => {
          const info = machineInfo(m)
          const mode = modeOf(m, prefs)
          const goal = prefs.goal[m.key] ?? defaultGoal(info)
          const amount = prefs.amount?.[m.key] ?? 'share'
          const pl = plan(m.key)
          return (
            <li key={m.key} className={`shop-machine is-${mode}`}>
              <div className="shop-head">
                <span className="shop-rank">{i + 1}</span>
                <span className="shop-title">
                  <b className="shop-name">{m.name}</b> <span className="shop-count">{m.pieces.length} module{m.pieces.length === 1 ? '' : 's'}</span>
                </span>
                <span className="shop-order">
                  <button type="button" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><Chevron up /></button>
                  <button type="button" aria-label={`Move ${m.name} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><Chevron /></button>
                </span>
              </div>
              {info ? (
                <div className="shop-controls">
                  <div className="mod-seg" role="group" aria-label={`What to do with ${m.name}`}>
                    {MODES.map((x) => (
                      <button key={x.id} type="button" className="chip" aria-pressed={mode === x.id} title={x.help} onClick={() => change({ mode: { ...prefs.mode, [m.key]: x.id } })}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                  {mode === 'plan' && (
                    <div className="mod-goal" role="group" aria-label={`Goal for ${m.name}`}>
                      {KEYS.filter((k) => info.weight[k] > 0).map((k) => (
                        <button key={k} type="button" className="chip" aria-pressed={goal === k} style={{ '--chip': TYPE_COLOR[k], '--chip-ink': 'var(--ink)' } as CSSProperties} onClick={() => change({ goal: { ...prefs.goal, [m.key]: k } })}>
                          {STAT[k]}
                        </button>
                      ))}
                    </div>
                  )}
                  {mode === 'plan' && (
                    <div className="mod-seg" role="group" aria-label={`How much ${m.name} gets`}>
                      <button type="button" className="chip" aria-pressed={amount === 'share'} title="Takes turns with the other machines" onClick={() => change({ amount: { ...prefs.amount, [m.key]: 'share' } })}>Share</button>
                      <button type="button" className="chip" aria-pressed={amount === 'max'} title="Picks before the sharing machines, as much as helps" onClick={() => change({ amount: { ...prefs.amount, [m.key]: 'max' } })}>Max it</button>
                      <label className={`shop-target ${typeof amount === 'number' ? 'is-on' : ''}`}>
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
                  )}
                </div>
              ) : (
                <p className="mod-fine">This helper has no data for this machine yet, so it is kept as it is.</p>
              )}
              {pl && pl.mode !== 'keep' && (
                <div className="shop-result">
                  {pl.mode === 'plan' && <BayGrid mask={pl.mask} layout={pl.layout} />}
                  <p className="shop-totals">
                    {KEYS.filter((k) => !info || info.weight[k] > 0).map((k, j) => (
                      <span key={k}>
                        {j > 0 && ' · '}
                        {STAT[k]} <b>{signed(pl.layout.total[k])}%</b> <small>(now {signed(pl.before[k])}%)</small>
                      </span>
                    ))}
                  </p>
                  {typeof amount === 'number' && pl.mode === 'plan' && pl.layout.total[pl.goal] < amount && (
                    <p className="mod-note">Can't reach {amount}% {STAT[pl.goal]} with the modules left over: this gets {signed(pl.layout.total[pl.goal])}%. Rank it higher or set machines above it to Share.</p>
                  )}
                  {pl.moveIn.length > 0 && (
                    <p className="shop-moves">
                      <b>Bring in:</b>{' '}
                      {pl.moveIn.map((mv, j) => (
                        <span key={j}>
                          {j > 0 && ', '}
                          <i className="shop-dot" style={{ background: typeColor(mv.piece.kind, mv.piece.stats) }} />
                          {nameOf(mv.piece)}
                          {mv.piece.traits.length > 0 && ` (${mv.piece.traits.map((t) => TRAITS.find((x) => x.id === t)?.name ?? t).join(', ')})`} from {mv.from}
                        </span>
                      ))}
                    </p>
                  )}
                  {pl.takeOut.length > 0 && (
                    <p className="shop-moves">
                      <b>Take out:</b> {pl.takeOut.map((p) => nameOf(p)).join(', ')}
                    </p>
                  )}
                  {pl.mode === 'plan' && !pl.moveIn.length && !pl.takeOut.length && <p className="mod-fine">No changes: keep it as it is.</p>}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
