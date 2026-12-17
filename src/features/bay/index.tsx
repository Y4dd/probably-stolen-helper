import { useEffect, useRef, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CUR, OPT } from './layouts'
import { H, kindOf, scoreLayout, W, type Layout } from './solver'
import './bay.css'

const ITERATION_CHOICES = [300_000, 1_000_000, 3_000_000, 10_000_000]

type Category = 'bloc' | 'machine' | 'cell' | 'spare' | 'clutter'
const LEGEND: { cat: Category; label: string }[] = [
  { cat: 'bloc', label: 'PB: PowerBloc (2x2), gives 2 kJ/night to each touching target' },
  { cat: 'machine', label: 'Machines with a cell: F filter, T grow tube, GR grey unit, PK pink unit' },
  { cat: 'cell', label: 'c: loose energy cell (charged)' },
  { cat: 'spare', label: 's: spare cylinder (charged only with "Count spares")' },
  { cat: 'clutter', label: 'Clutter, never charged: g green-capped, fl floppy, br/d devices, sd seed pack' },
]

function category(id: string): Category {
  if (kindOf(id, false) === 'bloc') return 'bloc'
  if (/^c[A-D]$/.test(id)) return 'cell'
  if (/^s\d$/.test(id)) return 'spare'
  if (kindOf(id, false) === 'target') return 'machine'
  return 'clutter'
}
const shortLabel = (id: string) => (category(id) === 'bloc' ? 'PB' : /^e\d$/.test(id) ? 'sd' : id)

function BayGrid({ layout, caption }: { layout: Layout; caption: string }) {
  const own = new Array<number>(W * H).fill(-1)
  layout.forEach((it, i) => it.cells.forEach(([x, y]) => (own[x + W * y] = i)))
  const edge = (a: number, b: number) => (a !== b ? '2px solid var(--text)' : undefined)
  return (
    <table className="bay-grid">
      <caption>{caption}</caption>
      <tbody>
        {Array.from({ length: H }, (_, y) => (
          <tr key={y}>
            {Array.from({ length: W }, (_, x) => {
              const o = own[x + W * y]
              const id = o >= 0 ? layout[o].id : ''
              return (
                <td
                  key={x}
                  className={o >= 0 ? `bay-${category(id)}` : 'bay-empty'}
                  style={{
                    borderRight: x < W - 1 ? edge(o, own[x + 1 + W * y]) : undefined,
                    borderBottom: y < H - 1 ? edge(o, own[x + W * (y + 1)]) : undefined,
                  }}
                >
                  {o >= 0 ? shortLabel(id) : ''}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type Run = { it: number; total: number; kj: number; layout: Layout; done: boolean }

export default function BayOptimizer() {
  const [iterations, setIterations] = useLocalStorage('bay:iterations', 1_000_000)
  const [seed, setSeed] = useLocalStorage('bay:seed', 1)
  const [spares, setSpares] = useLocalStorage('bay:spares', false)
  const [rot, setRot] = useLocalStorage('bay:rot', false)
  const [run, setRun] = useLocalStorage<Run | null>('bay:lastRun', null)
  const [running, setRunning] = useState(false)
  const worker = useRef<Worker | null>(null)

  const stop = () => {
    worker.current?.terminate()
    worker.current = null
    setRunning(false)
  }
  useEffect(() => () => worker.current?.terminate(), [])

  const start = () => {
    stop()
    const w = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    setRunning(true)
    setRun(null)
    w.onmessage = (e: MessageEvent<{ type: string; it: number; kj: number; layout: Layout }>) => {
      const { type, it, kj, layout } = e.data
      setRun({ it, total: iterations, kj, layout, done: type === 'done' })
      if (type === 'done') stop()
    }
    w.postMessage({ seed, iterations, spares, rot })
  }

  return (
    <div className="bay">
      <h2>Machine Bay optimizer</h2>
      <p>
        Arrange the Machine Bay (Expanded, {W} x {H}) for the most PowerBloc kJ per night. A target counts once per
        PowerBloc it touches along a side; corners don&apos;t count.{' '}
        <a href="https://gamerblurb.com/guides/probably-stolen-power-bloc-guide">PowerBloc rules (guide)</a>
      </p>

      <div className="bay-grids">
        <BayGrid layout={CUR} caption={`Current layout: ${scoreLayout(CUR, spares)} kJ/night`} />
        <BayGrid layout={OPT} caption={`Best found layout: ${scoreLayout(OPT, spares)} kJ/night`} />
        {run && (
          <BayGrid
            layout={run.layout}
            caption={`${run.done ? 'Fresh run' : 'Best so far'}: ${run.kj} kJ/night`}
          />
        )}
      </div>

      <ul className="bay-legend" aria-label="Legend">
        {LEGEND.map((l) => (
          <li key={l.cat}>
            <span className={`bay-swatch bay-${l.cat}`} aria-hidden="true" /> {l.label}
          </li>
        ))}
      </ul>

      <fieldset className="bay-controls">
        <legend>Run a fresh optimization</legend>
        <label>
          Iterations{' '}
          <select value={iterations} onChange={(e) => setIterations(Number(e.target.value))} disabled={running}>
            {ITERATION_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seed{' '}
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Math.trunc(Number(e.target.value)) || 0)}
            disabled={running}
          />
        </label>
        <label>
          <input type="checkbox" checked={spares} onChange={(e) => setSpares(e.target.checked)} disabled={running} />{' '}
          Count spare cylinders as chargeable
        </label>
        <label>
          <input type="checkbox" checked={rot} onChange={(e) => setRot(e.target.checked)} disabled={running} /> Allow
          rotating machines
        </label>
        {running ? (
          <button type="button" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="button" onClick={start}>
            Optimize
          </button>
        )}
      </fieldset>

      <div aria-live="polite">
        {running && (
          <p>
            <progress value={run?.it ?? 0} max={iterations} /> {(run?.it ?? 0).toLocaleString()} /{' '}
            {iterations.toLocaleString()} iterations, best {run?.kj ?? 0} kJ/night
          </p>
        )}
        {!running && run && !run.done && (
          <p className="muted">
            Stopped at {run.it.toLocaleString()} of {run.total.toLocaleString()} iterations.
          </p>
        )}
      </div>
      <p className="muted">
        Item footprints come from one player&apos;s bay screenshot. Annealing is random: try other seeds or more
        iterations. 52 kJ is the best found so far, not a proven maximum.
      </p>
    </div>
  )
}
