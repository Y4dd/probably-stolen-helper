import { describe, expect, it } from 'vitest'
import { applySwaps, asBattery, asConverter, chooseSwap, converterSwaps, swapSay } from './converters'
import { GROUP_WEIGHT, joinBays } from './acrossBays'
import { anneal, better } from './solver'
import { fedKj, type Bay, type BayItem } from './model'
import save2 from './save2-dec18-2241.fixture.json'

const part = (uid: string, kind: BayItem['kind'], x: number, y: number, extra: Partial<BayItem> = {}): BayItem =>
  ({ uid, catalogId: uid, name: uid, w: 1, h: 1, x, y, rot: 0, kind, ...extra })
const projector = (x: number, y: number) => part('proj', 'other', x, y, { name: 'Mirage Projector', converter: { draw: 4, rate: 1.5 } })
const cell = (uid: string, x: number, y: number, now: number) => part(uid, 'target', x, y, { catalogId: 'energy_credit', name: 'Energy Cell', charge: { now, max: 100 } })

describe('converter machines', () => {
  it('search as battery machines and go back as they are for Apply', () => {
    const p = projector(0, 0)
    const [b] = asBattery([p])
    expect(b).toMatchObject({ kind: 'target', need: 4 })
    expect(asConverter([b])).toEqual([p])
  })

  it('suggest a swap when PowerBlocs cover the draw, with the loose cell that loses least', () => {
    // two blocs on the projector (2 x 2 kJ = its 4), a full cell charged by a bloc, an empty one charged by none
    const bay: Bay = { name: 'Bay', w: 5, h: 3, items: [part('b1', 'bloc', 0, 0), projector(1, 0), part('b2', 'bloc', 2, 0), cell('full', 3, 0, 100), cell('low', 0, 2, 16)] }
    const [s] = converterSwaps([bay])
    expect(s).toMatchObject({ supply: 4, draw: 4, credits: 6 })
    expect(s.cell?.item.uid).toBe('low')
    expect(swapSay(s, [bay])).toMatch(/swap its Current Converter for a cell: fit the Energy Cell at 16\/100 kJ\. PowerBlocs give it 4 kJ a night for the 4 it draws, 0 to spare, and you stop paying about 6 credits/)
  })

  it('say to keep the converter when the layout falls short, and to buy a cell when none is spare', () => {
    const short: Bay = { name: 'Bay', w: 3, h: 1, items: [part('b1', 'bloc', 0, 0), projector(1, 0)] }
    const [s] = converterSwaps([short])
    expect(s.cell).toBeNull()
    expect(swapSay(s, [short])).toMatch(/keep its Current Converter\. The best layout found gives it only 2 of the 4 kJ/)
    const psu: Bay = { ...short, psu: true }
    expect(swapSay(converterSwaps([psu])[0], [psu])).toMatch(/fit an Energy Cell \(none spare in your bays, so buy one\)/)
  })

  it('choose the swap only when every converter machine is fed and the others lose nothing', () => {
    const bay: Bay = { name: 'Bay', w: 3, h: 1, items: [part('b1', 'bloc', 0, 0), projector(1, 0), part('b2', 'bloc', 2, 0)] }
    const fed = converterSwaps([bay])
    expect(chooseSwap(10, 10, fed, [bay])).toMatchObject({ use: "on", swap: true })
    const lost = chooseSwap(10, 8, fed, [bay])
    expect(lost.use).toBe('off')
    expect(lost.say[0]).toMatch(/feeds it all 4 kJ, so a cell could replace its Current Converter \(about 6 credits a night saved\), but your other machines would get 2 kJ a night less/)
    const short = converterSwaps([{ ...bay, items: bay.items.slice(0, 2) }])
    expect(chooseSwap(10, 12, short, [bay]).swap).toBe(false)
  })

  it("feeds the real save's Mirage Projector its 16 kJ when asked (save_2, Dec 18 2026 22:41)", () => {
    const bays = save2 as unknown as Bay[]
    const search = (input: Bay[]) => {
      const j = joinBays(input)
      const r = Array.from({ length: 2 }, (_, k) => anneal({ bay: j.bay, seed: 40 + k, iterations: 1_000_000, groups: j.groups(GROUP_WEIGHT) })).reduce(better)
      const out = j.split(r.items).map((b) => ({ ...b, items: asConverter(b.items) }))
      return { out, fed: out.reduce((a, b) => a + fedKj(b).fed, 0) }
    }
    const on = search(bays.map((b) => ({ ...b, items: asBattery(b.items) })))
    // nothing is lost, and the projector is stored with its converter again
    expect(on.out.flatMap((b) => b.items).length).toBe(bays.flatMap((b) => b.items).length)
    expect(on.out.flatMap((b) => b.items).find((i) => i.name === 'Mirage Projector')).toMatchObject({ kind: 'other', converter: { draw: 16, rate: 1 } })
    const swaps = converterSwaps(on.out)
    expect(swaps.map((s) => s.machine.name)).toEqual(['Mirage Projector'])
    expect(swaps[0].supply).toBeGreaterThanOrEqual(16)
    expect(swaps[0].cell).not.toBeNull()
  }, 60_000)
})

it('shows the fed-converter layout without the swap when it happens to feed the others better', () => {
  const bay: Bay = { name: 'Bay', w: 3, h: 1, items: [part('b1', 'bloc', 0, 0), projector(1, 0)] }
  expect(chooseSwap(8, 10, converterSwaps([bay]), [bay])).toMatchObject({ use: 'on', swap: false })
})

it('applies a swap: the machine becomes a battery machine with the cell, and the loose cell leaves the bay', () => {
  const bay: Bay = { name: 'Bay', w: 5, h: 3, items: [part('b1', 'bloc', 0, 0), projector(1, 0), part('b2', 'bloc', 2, 0), cell('low', 0, 2, 16)] }
  const [out] = applySwaps([bay], converterSwaps([bay]))
  expect(out.items.map((i) => i.uid)).toEqual(['b1', 'proj', 'b2'])
  expect(out.items[1]).toMatchObject({ kind: 'target', need: 4, charge: { now: 16, max: 100 } })
  expect(out.items[1].converter).toBeUndefined()
})
