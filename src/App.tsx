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
import { Icon, type IconName } from './lib/Icon'
import { navStatus } from './lib/navStatus'
import { tabFromHash } from './lib/route'
import { STORED_EVENT } from './lib/useLocalStorage'

// One tool per feature, in the order of a play session. Each feature owns its folder under src/features/ (see PLAN.md).
// `short` is the label under the icon in the rail and the phone's bottom bar.
const tools = [
  { id: 'tonight', name: 'Tonight', short: 'Tonight', icon: 'tonight', Component: Tonight },
  { id: 'inventory', name: 'Inventory', short: 'Items', icon: 'inventory', Component: Inventory },
  { id: 'chemicals', name: 'Chemicals', short: 'Recipes', icon: 'chemicals', Component: Chemicals },
  { id: 'bay', name: 'Machine Bay', short: 'Bay', icon: 'bay', Component: Bay },
  { id: 'modules', name: 'Modules', short: 'Modules', icon: 'modules', Component: Modules },
  { id: 'energy', name: 'Energy', short: 'Energy', icon: 'energy', Component: Energy },
  { id: 'reference', name: 'Reference', short: 'Wiki', icon: 'reference', Component: Reference },
] satisfies { icon: IconName; [key: string]: unknown }[]

const TAB_KEY = 'app:tab'
const isTool = (id: string | null) => tools.some((t) => t.id === id)

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getTab = () => tabFromHash(window.location.hash)

const stored = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

// The tool list. Each tool shows a live figure from the player's own data (items, kJ, things to buy, warnings),
// refreshed shortly after any tool saves. It keeps its own state so a refresh never re-renders the open page.
function ToolNav({ active }: { active: string }) {
  const [status, setStatus] = useState(() => navStatus(stored))
  useEffect(() => {
    let timer = 0
    const refresh = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => setStatus(navStatus(stored)), 150)
    }
    window.addEventListener(STORED_EVENT, refresh)
    return () => {
      window.removeEventListener(STORED_EVENT, refresh)
      clearTimeout(timer)
    }
  }, [])

  return (
    <nav aria-label="Tools" className="app-tabs">
      {tools.map((t) => {
        const badge = status[t.id]
        const alert = badge?.tone === 'danger' || badge?.tone === 'warn'
        return (
          <a key={t.id} href={`#${t.id}`} className="app-tab" aria-current={t.id === active ? 'page' : undefined} aria-keyshortcuts={String(tools.indexOf(t) + 1)}>
            <Icon name={t.icon} />
            <span className="app-tab-long">{t.name}</span>
            <span className="app-tab-short" aria-hidden="true">{t.short}</span>
            {badge && (
              <span className={`app-tab-badge${badge.tone ? ` tone-${badge.tone}` : ''}${alert ? ' is-alert' : ''}`} title={badge.label}>
                <span aria-hidden="true">{badge.text}</span>
                <span className="visually-hidden">, {badge.label}</span>
              </span>
            )}
          </a>
        )
      })}
    </nav>
  )
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, getTab)
  // Bumped after a save import or undo so the current tab remounts and re-reads storage.
  const [rev, setRev] = useState(0)
  // Valid hash first (links, reload), then the last tab used, then Tonight.
  const last = stored(TAB_KEY)
  const active = isTool(hash) ? hash : isTool(last) ? last! : tools[0].id
  const tool = tools.find((t) => t.id === active)!

  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, active)
    } catch {
      // private mode: the hash still keeps the tab
    }
  }, [active])

  // The browser tab names the open tool.
  useEffect(() => {
    document.title = `${tool.name} · Probably Stolen Helper`
  }, [tool.name])

  // 1 to 7 open a tool, in list order, from anywhere outside a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target
      const typing = el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
      const t = tools[Number(e.key) - 1]
      if (!t || typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      e.preventDefault()
      window.location.hash = t.id
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A new tab starts at its top, not at the old tab's scroll position (first render keeps the browser's restore).
  const shown = useRef(active)
  useEffect(() => {
    if (shown.current !== active) window.scrollTo(0, 0)
    shown.current = active
  }, [active])

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to {tool.name}</a>
      {/* Side panel on wide screens, icon rail on narrower ones, a top row plus bottom bar on phones (see index.css). */}
      <div className="app-side">
        <h1 className="app-title">
          <span className="app-title-full">Probably Stolen <span className="app-title-sub">Helper</span></span>
          <span className="app-title-mono" aria-hidden="true">PS</span>
        </h1>
        <HeaderSearch tabs={tools} />
        <ToolNav active={active} />
        <p className="app-hint" aria-hidden="true"><kbd className="kbd">1</kbd> to <kbd className="kbd">7</kbd> switch tools</p>
        <SaveLoader onChange={() => setRev((r) => r + 1)} />
      </div>
      <main className="app-main" id="main" tabIndex={-1}>
        {/* keyed so a tab switch or a save import remounts the page (and replays its short fade) */}
        <div className="app-page" key={`${tool.id}:${rev}`}>
          <tool.Component />
        </div>
      </main>
    </>
  )
}
