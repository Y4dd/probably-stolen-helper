import { useEffect, useSyncExternalStore } from 'react'
import Inventory from './features/inventory'
import Chemicals from './features/chemicals'
import Bay from './features/bay'
import Energy from './features/energy'
import Reference from './features/reference'

// One tab per feature. Each feature owns its folder under src/features/ (see PLAN.md).
const tools = [
  { id: 'inventory', name: 'Inventory', Component: Inventory },
  { id: 'chemicals', name: 'Chemicals', Component: Chemicals },
  { id: 'bay', name: 'Bay optimizer', Component: Bay },
  { id: 'energy', name: 'Energy', Component: Energy },
  { id: 'reference', name: 'Reference', Component: Reference },
] as const

const blurbs: Record<string, string> = {
  inventory: 'Keep track of what you own, what it cost and what it is worth.',
  chemicals: 'Work out what your recipes need and what you can make.',
  bay: 'Lay out your Machine Bay so PowerBlocs charge as much as possible.',
  energy: 'See how much power your machines use each night.',
  reference: 'Look up machines, items, vendors and salvage.',
}

const TAB_KEY = 'app:tab'
const isTool = (id: string | null) => tools.some((t) => t.id === id)

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getHash = () => decodeURIComponent(window.location.hash.slice(1))

function storedTab() {
  try {
    return localStorage.getItem(TAB_KEY)
  } catch {
    return null
  }
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, getHash)
  // Valid hash first (links, reload), then the last tab used, then the first tab.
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

  return (
    <>
      <header className="app-header">
        <h1 className="app-title">Probably Stolen Helper</h1>
        <nav aria-label="Tools" className="app-tabs">
          {tools.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="app-tab" aria-current={t.id === active ? 'page' : undefined}>
              {t.name}
            </a>
          ))}
        </nav>
        <p className="app-blurb">{blurbs[active]}</p>
      </header>
      <main className="app-main">
        <tool.Component key={tool.id} />
      </main>
    </>
  )
}
