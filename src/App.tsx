import { useState } from 'react'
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
        <tool.Component />
      </main>
    </>
  )
}
