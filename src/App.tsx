import { useState } from 'react'

// Each tool is a placeholder until its feature is built (see CLAUDE.md feature list).
const tools = [
  { id: 'inventory', name: 'Inventory', blurb: 'Track what you own, what it cost and what it is worth.' },
  { id: 'recipes', name: 'Chemicals', blurb: 'Work out ingredients and yields for chemical recipes.' },
  { id: 'bay', name: 'Bay optimizer', blurb: 'Arrange your Machine Bay for the most PowerBloc kJ per night.' },
] as const

export default function App() {
  const [active, setActive] = useState<string>(tools[0].id)
  const tool = tools.find((t) => t.id === active)!

  return (
    <>
      <header>
        <h1>Probably Stolen Helper</h1>
        <nav aria-label="Tools">
          {tools.map((t) => (
            <button key={t.id} aria-pressed={t.id === active} onClick={() => setActive(t.id)}>
              {t.name}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <h2>{tool.name}</h2>
        <p>{tool.blurb}</p>
        <p className="muted">Coming soon.</p>
      </main>
    </>
  )
}
