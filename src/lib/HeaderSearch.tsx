import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { searchAll, type TabInfo } from './search'
import { SEED_RECIPES, type Recipe } from '../features/chemicals/recipes'

function storedRecipes(): Recipe[] {
  try {
    const v = JSON.parse(localStorage.getItem('chemicals:recipes') ?? 'null')
    return Array.isArray(v) ? v.filter((r) => typeof r?.name === 'string' && Array.isArray(r.ingredients)) : SEED_RECIPES
  } catch {
    return SEED_RECIPES
  }
}

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

// Combobox over tabs, recipes and Reference entries. "/" focuses it from anywhere outside a field.
export function HeaderSearch({ tabs }: { tabs: TabInfo[] }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const hits = useMemo(() => searchAll(query, tabs, storedRecipes()), [query, tabs])
  const shown = open && query.trim() !== ''

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const go = (href: string) => {
    window.location.hash = href
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (hits.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length)
    } else if (e.key === 'Enter' && shown && hits[active]) {
      e.preventDefault()
      go(hits[active].href)
    } else if (e.key === 'Escape') {
      if (shown) setOpen(false)
      else setQuery('')
    }
  }

  return (
    <div className="app-search">
      <label className="visually-hidden" htmlFor={`${listId}-input`}>Search</label>
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && hits[active] ? `${listId}-${active}` : undefined}
        aria-keyshortcuts="/"
        placeholder="Search  /"
        autoComplete="off"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <ul id={listId} role="listbox" aria-label="Search results" className="app-search-results" hidden={!shown}>
        {hits.map((h, i) => (
          <li
            key={h.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className="app-search-hit"
            onMouseDown={(e) => { e.preventDefault(); go(h.href) }}
            onMouseEnter={() => setActive(i)}
          >
            {h.label} <span className="muted">{h.kind}</span>
          </li>
        ))}
        {hits.length === 0 && <li className="app-search-none muted" role="option" aria-selected="false" aria-disabled="true">Nothing matches.</li>}
      </ul>
    </div>
  )
}
