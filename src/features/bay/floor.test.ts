import { describe, expect, it } from 'vitest'
import { broughtSay, floorLeft, fromFloor, keepHelpful, placeFloor } from './floor'
import { GROUP_WEIGHT, joinBays } from './acrossBays'
import { anneal, better } from './solver'
import { canPlace, fedKj, normalizeStore, type Bay, type BayItem } from './model'
import save2 from './save2-dec19-0601.fixture.json'

const part = (uid: string, kind: BayItem['kind'], x = 0, y = 0, w = 1, h = 1, extra: Partial<BayItem> = {}): BayItem =>
  ({ uid, catalogId: uid, name: uid, w, h, x, y, rot: 0, kind, ...extra })

describe('shop floor parts', () => {
  it('start in the first free spots, biggest first, and say which have no room', () => {
    const a: Bay = { name: 'A', w: 2, h: 2, items: [part('m', 'target', 0, 0, 1, 2, { need: 4 })] }
    const b: Bay = { name: 'B', w: 2, h: 1, items: [] }
    const { bays, noRoom } = placeFloor([a, b], [part('c', 'target'), part('pb', 'bloc', 0, 0, 2, 2), part('c2', 'target', 0, 0, 1, 2)])
    // the 2 x 2 bloc fits nowhere; the tall cell takes A's free column, the small one goes to B
    expect(noRoom.map((i) => i.uid)).toEqual(['pb'])
    expect(bays[0].items.map((i) => i.uid)).toEqual(['m', 'floor:c2'])
    expect(bays[1].items.map((i) => i.uid)).toEqual(['floor:c'])
    for (const x of bays) for (const it of x.items) expect(canPlace({ ...x, items: x.items }, it)).toBeNull()
  })

  it('go back to the floor when they do nothing, including a bloc left idle once its cell goes', () => {
    // floor bloc between a floor cell and nothing else; the floor cell is only charged by that bloc
    const bay: Bay = { name: 'A', w: 5, h: 1, items: [part('floor:pb', 'bloc', 0), part('floor:c', 'target', 1), part('m', 'target', 3, 0, 1, 1, { need: 2 }), part('floor:far', 'target', 4)] }
    const kept = keepHelpful([bay])
    expect(kept.bays[0].items.map((i) => i.uid)).toEqual(['floor:pb', 'floor:c', 'm'])
    expect(kept.brought.map((b) => b.item.uid)).toEqual(['floor:pb', 'floor:c'])
    const idle: Bay = { name: 'A', w: 4, h: 1, items: [part('floor:pb', 'bloc', 0), part('floor:mirage', 'other', 1)] }
    expect(keepHelpful([idle]).bays[0].items).toEqual([])
  })

  it('say what to carry in and what stays on the floor', () => {
    const pb = part('pb', 'bloc'), c = part('c', 'target'), m = part('mirage', 'other')
    const bays: Bay[] = [{ name: 'Bay 1', w: 3, h: 1, items: [{ ...pb, uid: 'floor:pb', name: 'PowerBloc' }, { ...c, uid: 'floor:c', name: 'Energy Cell', x: 1 }] }]
    expect(broughtSay(keepHelpful(bays).brought)).toBe('PowerBloc to Bay 1, Energy Cell to Bay 1')
    expect(floorLeft([pb, c, m], bays).map((i) => i.uid)).toEqual(['mirage'])
    expect(floorLeft([pb, c, m], bays, ['floor:mirage'])).toEqual([])
    expect(fromFloor({ uid: 'floor:x' }) && !fromFloor({ uid: 'x' })).toBe(true)
  })

  it('are kept by the Machine Bay store', () => {
    const s = normalizeStore({ bays: [{ name: 'A', w: 2, h: 2, items: [] }], active: 0, floor: [part('pb', 'bloc', 0, 0, 2, 2), { bad: true }] })
    expect(s.floor?.map((i) => i.uid)).toEqual(['pb'])
    expect(normalizeStore({ bays: [{ name: 'A', w: 2, h: 2, items: [] }], active: 0 }).floor).toBeUndefined()
  })

  it('from the real save all fit, and the useful ones are brought in (save_2, Dec 19 2026 06:01)', () => {
    const { bays, floor } = save2 as unknown as { bays: Bay[]; floor: BayItem[] }
    expect(floor.map((i) => i.name).sort()).toEqual(['Energy Cell', 'Energy Cell', 'Energy Cell', 'Energy Cell', 'Energy Cell', 'Energy Cell', 'Mirage Projector', 'PowerBloc', 'PowerBloc', 'PowerBloc', 'PowerBloc'])
    const placed = placeFloor(bays, floor)
    expect(placed.noRoom).toEqual([])
    const j = joinBays(placed.bays)
    const r = Array.from({ length: 2 }, (_, k) => anneal({ bay: j.bay, seed: 60 + k, iterations: 1_000_000, groups: j.groups(GROUP_WEIGHT) })).reduce(better)
    const { bays: out, brought } = keepHelpful(j.split(r.items))
    // every bay part stays; every floor part is either brought in or left on the floor
    expect(out.flatMap((b) => b.items).filter((i) => !fromFloor(i)).length).toBe(bays.flatMap((b) => b.items).length)
    expect(brought.length + floorLeft(floor, out).length).toBe(floor.length)
    expect(brought.filter((b) => b.item.kind === 'bloc').length).toBeGreaterThan(0)
    // the Mirage Projector runs on its converter, so without the swap it does nothing in a bay and stays out
    expect(floorLeft(floor, out).map((i) => i.name)).toContain('Mirage Projector')
    const before = bays.reduce((a, b) => a + fedKj(b).fed, 0), after = out.reduce((a, b) => a + fedKj(b).fed, 0)
    expect(after).toBeGreaterThan(before)
  }, 60_000)
})
