import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Tonight from './features/tonight'
import Inventory from './features/inventory'
import Chemicals from './features/chemicals'
import Bay from './features/bay'
import Energy from './features/energy'
import Reference from './features/reference'
import Modules from './features/modules'
import { SaveLoader } from './lib/save/SaveLoader'
import { HeaderSearch } from './lib/HeaderSearch'
import { tabFromHash } from './lib/route'

// One tab per feature, in the order of a play session. Each feature owns its folder under src/features/ (see PLAN.md).
// `short` is the label in the phone's bottom tab bar.
const tools = [
  { id: 'tonight', name: 'Tonight', short: 'Tonight', Component: Tonight },
  { id: 'inventory', name: 'Inventory', short: 'Items', Component: Inventory },
  { id: 'chemicals', name: 'Chemicals', short: 'Recipes', Component: Chemicals },
  { id: 'bay', name: 'Machine Bay', short: 'Bay', Component: Bay },
  { id: 'modules', name: 'Modules', short: 'Modules', Component: Modules },
  { id: 'energy', name: 'Energy', short: 'Energy', Component: Energy },
  { id: 'reference', name: 'Reference', short: 'Wiki', Component: Reference },
]

const TAB_KEY = 'app:tab'
const isTool = (id: string | null) => tools.some((t) => t.id === id)

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getTab = () => tabFromHash(window.location.hash)

function storedTab() {
  try {
    return localStorage.getItem(TAB_KEY)
  } catch {
    return null
  }
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, getTab)
  // Bumped after a save import or undo so the current tab remounts and re-reads storage.
  const [rev, setRev] = useState(0)
  // Valid hash first (links, reload), then the last tab used, then Tonight.
  const stored = storedTab()
  const active = isTool(hash) ? hash : isTool(stored) ? stored! : tools[0].id
  const tool = tools.find((t) => t.id === active)!

  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, active)
    } catch {
      // private mode: the hash still keeps the tab
    }
  }, [active])

  // A new tab starts at its top, not at the old tab's scroll position (first render keeps the browser's restore).
  const shown = useRef(active)
  useEffect(() => {
    if (shown.current !== active) window.scrollTo(0, 0)
    shown.current = active
  }, [active])

  return (
    <>
      <header className="app-header">
        <h1 className="app-title">Probably Stolen Helper</h1>
        <div className="app-actions">
          <HeaderSearch tabs={tools} />
          {/* Tonight's hero already offers loading a save, so the header copy steps back there */}
          <SaveLoader quiet={active === 'tonight'} onChange={() => setRev((r) => r + 1)} />
        </div>
      </header>
      <nav aria-label="Tools" className="app-tabs">
        {tools.map((t) => (
          <a key={t.id} href={`#${t.id}`} className="app-tab" aria-current={t.id === active ? 'page' : undefined}>
            <span className="app-tab-long">{t.name}</span>
            <span className="app-tab-short" aria-hidden="true">{t.short}</span>
          </a>
        ))}
      </nav>
      <main className="app-main">
        <tool.Component key={`${tool.id}:${rev}`} />
      </main>
    </>
  )
}
