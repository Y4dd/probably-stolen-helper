import { expect, test } from 'vitest'
import { navStatus } from './navStatus'

const store = (values: Record<string, unknown>) => (key: string) => (key in values ? JSON.stringify(values[key]) : null)


test('a bay that leaves machines short shows its kJ in orange, with the shortfall in words', () => {
  const bloc = { uid: 'b', name: 'PowerBloc', w: 2, h: 2, x: 0, y: 0, rot: 0, kind: 'bloc' }
  const furnace = { uid: 'f', name: 'Furnace', w: 3, h: 3, x: 2, y: 0, rot: 0, kind: 'target', need: 8 }
  const s = navStatus(store({ 'bay:layout': { bays: [{ name: 'Machine Bay', w: 11, h: 14, items: [bloc, furnace] }], active: 0 } }))
  expect(s.bay).toEqual({ text: '2 kJ', label: '2 kJ a night, machines 6 kJ short', tone: 'warn' })
})
