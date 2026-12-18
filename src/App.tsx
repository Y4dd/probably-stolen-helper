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
import { navStatus, type NavBadge } from './lib/navStatus'
import { tabFromHash } from './lib/route'
import { STORED_EVENT } from './lib/useLocalStorage'

// One tool per feature, in the order of a play session. Each feature owns its folder under src/features/ (see PLAN.md).
// One name per tool in every layout: side panel, rail and phone bar.
const tools = [
  { id: 'tonight', name: 'Tonight', icon: 'tonight', Component: Tonight },
  { id: 'inventory', name: 'Inventory', icon: 'inventory', Component: Inventory },
  { id: 'chemicals', name: 'Chemicals', icon: 'chemicals', Component: Chemicals },
  { id: 'bay', name: 'Machine Bay', icon: 'bay', Component: Bay },
  { id: 'modules', name: 'Modules', icon: 'modules', Component: Modules },
  { id: 'energy', name: 'Energy', icon: 'energy', Component: Energy },
  { id: 'reference', name: 'Reference', icon: 'reference', Component: Reference },
] satisfies { icon: IconName; [key: string]: unknown }[]

// The phone bar holds the first four; the rest open from More.
const PHONE_BAR = 4
const isAlert = (b?: NavBadge) => b?.tone === 'danger' || b?.tone === 'warn'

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

  const [more, setMore] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  // the More sheet closes on a pick, Escape, a tap outside it, or any tab change
  useEffect(() => {
    if (!more) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMore(false)
      moreRef.current?.querySelector<HTMLElement>('.app-more')?.focus()
    }
    const onDown = (e: PointerEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMore(false) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [more])
  useEffect(() => setMore(false), [active])

  const tab = (t: (typeof tools)[number], extra = '') => {
    const badge = status[t.id]
    return (
      <a key={t.id} href={`#${t.id}`} className={`app-tab${extra}`} aria-current={t.id === active ? 'page' : undefined} aria-keyshortcuts={String(tools.indexOf(t) + 1)}>
        <Icon name={t.icon} />
        <span className="app-tab-name">{t.name}</span>
        {badge && (
          <span className={`app-tab-badge${badge.tone ? ` tone-${badge.tone}` : ''}${isAlert(badge) && t.id === 'tonight' ? ' is-summary' : ''}`} title={badge.label}>
            <span aria-hidden="true">{badge.text}</span>
            <span className="visually-hidden">, {badge.label}</span>
          </span>
        )}
      </a>
    )
  }
  const rest = tools.slice(PHONE_BAR)
  // More keeps its three dots, so it always reads as More; while one of its tools is open it is lit and names that tool.
  // No alert dots on the rail or the phone bar: Tonight's count is the one warning mark where figures don't fit.
  const shown = rest.find((t) => t.id === active)

  return (
    <nav aria-label="Tools" className="app-tabs">
      {tools.map((t, i) => tab(t, i >= PHONE_BAR ? ' is-overflow' : ''))}
      <div className="app-more-wrap" ref={moreRef}>
        <button type="button" className={`app-tab app-more${shown ? ' is-current' : ''}`} aria-expanded={more} aria-controls="app-more-sheet" onClick={() => setMore(!more)}>
          <Icon name="more" />
          <span className="app-tab-name">{shown?.name ?? 'More'}</span>
          {shown && <span className="visually-hidden">, more tools</span>}
        </button>
        <div id="app-more-sheet" className="app-more-sheet" hidden={!more}>
          {rest.map((t) => tab(t))}
        </div>
      </div>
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
