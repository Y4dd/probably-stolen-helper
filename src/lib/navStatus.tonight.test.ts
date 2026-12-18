import { expect, test } from 'vitest'
import { navStatus } from './navStatus'

const store = (values: Record<string, unknown>) => (key: string) => (key in values ? JSON.stringify(values[key]) : null)

test('a short bay counts as a warning on Tonight even when Energy has machines, and Energy drops its green OK', () => {
  const bloc = { uid: 'b', name: 'PowerBloc', w: 2, h: 2, x: 0, y: 0, rot: 0, kind: 'bloc' }
  const furnace = { uid: 'f', name: 'Furnace', w: 3, h: 3, x: 2, y: 0, rot: 0, kind: 'target', need: 8 }
  const s = navStatus(store({
    'bay:layout': { bays: [{ name: 'Machine Bay', w: 11, h: 14, items: [bloc, furnace] }], active: 0 },
    'energy:machines': [{ id: 'a', name: 'Furnace', capacity: 100, charge: 100, received: 2, draw: 8 }],
  }))
  expect(s.tonight).toMatchObject({ text: '1', tone: 'warn', label: '6 kJ short a night' })
  expect(s.energy?.tone).toBeUndefined()
  expect(s.energy?.text).toMatch(/^\d+ nights$/)
})
