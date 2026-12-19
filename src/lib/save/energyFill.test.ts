import { expect, test } from 'vitest'
import { energyFromBay } from './energyFill'

const bay = (items: unknown[]) => ({ bays: [{ name: 'Bay', w: 11, h: 14, items }], active: 0 })
const bloc = { uid: 'b', name: 'PowerBloc', w: 2, h: 2, x: 0, y: 0, rot: 0, kind: 'bloc' }
const furnace = { uid: 'f', name: 'Furnace', w: 3, h: 3, x: 2, y: 0, rot: 0, kind: 'target' }

test('a bay with a powered machine fills the monitor, keeping machines already there', () => {
  const kept = { id: 'k', name: 'Fridge', capacity: 100, charge: 50, draw: 2, received: 0 }
  const out = energyFromBay(JSON.stringify([kept]), bay([bloc, furnace]))!
  expect(out[0]).toEqual(kept)
  expect(out[1]).toMatchObject({ name: 'Furnace', received: 2 })
})

test('no machine to charge: nothing to write', () => {
  expect(energyFromBay(null, bay([bloc]))).toBeNull()
  expect(energyFromBay('broken', null)).toBeNull()
})

test('a machine on a cell outside the bays joins the monitor with nothing from PowerBlocs', () => {
  const fountain = { uid: 'v', name: 'Vending Fountain', w: 4, h: 7, x: 0, y: 0, rot: 0, kind: 'target', need: 4, charge: { now: 20, max: 100 } }
  const out = energyFromBay(null, { ...bay([bloc, furnace]), fixed: [fountain] })!
  expect(out.find((m) => m.name === 'Vending Fountain')).toMatchObject({ received: 0, draw: 4, charge: 20, capacity: 100 })
})
