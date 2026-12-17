import { expect, test } from 'vitest'
import { navStatus } from './navStatus'

const store = (values: Record<string, unknown>) => (key: string) => (key in values ? JSON.stringify(values[key]) : null)

test('nothing stored: no figures', () => {
  expect(navStatus(() => null)).toEqual({})
})

test('counts items and spare modules', () => {
  const s = navStatus(store({
    'inventory:items': [{ name: 'PowerBloc', quantity: 3, unitValue: 200 }, { name: 'Peat', quantity: 2, unitValue: 0 }],
    'modules:spares': [{ count: 2 }, {}],
  }))
  expect(s.inventory).toEqual({ text: '5', label: '5 items' })
  expect(s.modules).toEqual({ text: '3', label: '3 spare modules' })
  expect(s.energy).toBeUndefined()
})

test('a battery that runs dry tonight is a red alert on Energy and Tonight', () => {
  const s = navStatus(store({ 'energy:machines': [{ id: 'a', name: 'Furnace', capacity: 100, charge: 4, received: 0, draw: 8 }] }))
  expect(s.energy).toMatchObject({ text: 'Runs dry', tone: 'danger' })
  expect(s.tonight).toMatchObject({ text: '1', tone: 'danger' })
})
