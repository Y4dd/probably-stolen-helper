import { describe, expect, it } from 'vitest'
import { links } from './links'
import { defaultStore, KJ_PER_PAIR, scoreBay, type BayItem } from './model'

const item = (uid: string, kind: BayItem['kind'], x: number, y: number, w = 1, h = 1): BayItem =>
  ({ uid, catalogId: uid, name: uid, w, h, x, y, rot: 0, kind })

describe('links', () => {
  it('marks the middle of the shared side, once per PowerBloc and item', () => {
    const l = links([item('b', 'bloc', 0, 0, 2, 2), item('right', 'target', 2, 0, 1, 2), item('under', 'target', 1, 2), item('junk', 'other', 0, 2)])
    expect(l).toEqual([{ bloc: 'b', target: 'right', x: 2, y: 1 }, { bloc: 'b', target: 'under', x: 1.5, y: 2 }])
  })
  it('agrees with the score on the example bay', () => {
    const { items } = defaultStore().bays[0]
    const { kj, charged } = scoreBay({ items })
    const l = links(items)
    expect(l.length * KJ_PER_PAIR).toBe(kj)
    for (const [uid, n] of charged) expect(l.filter((x) => x.target === uid).length).toBe(n)
  })
})
