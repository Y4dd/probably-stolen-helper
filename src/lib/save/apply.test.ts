import { describe, expect, it } from 'vitest'
import { IMPORT_VERSION, nextBayStore, nextInventory, readSaveRecord, staleImport, undo, write } from './apply'
import type { Item } from '../../features/inventory/inventory'
import type { Bay } from '../../features/bay/model'

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
const item = (name: string): Item => ({ id: 'same', name, category: '', quantity: 1, unitCost: 0, unitValue: 0, location: '', notes: '' })
const bay = (name: string): Bay => ({
  name, w: 4, h: 4, items: [{ uid: 'a', catalogId: 'powerbloc', name: 'PowerBloc', w: 2, h: 2, x: 0, y: 0, rot: 0, kind: 'bloc' }],
})

describe('nextInventory', () => {
  it('appends with fresh ids, so adding twice never repeats an id', () => {
    const once = nextInventory(null, [item('a')], 'add')
    const twice = nextInventory(JSON.stringify(once), [item('a')], 'add')
    expect(twice).toHaveLength(2)
    expect(new Set(twice.map((i) => i.id)).size).toBe(2)
  })
  it('replaces, and treats a corrupt value as empty', () => {
    expect(nextInventory(JSON.stringify([item('x')]), [item('a')], 'replace').map((i) => i.name)).toEqual(['a'])
    expect(nextInventory('{oops', [item('a')], 'add')).toHaveLength(1)
  })
})

describe('nextBayStore', () => {
  it('takes every bay from the save, opening the first', () => {
    const next = nextBayStore([bay('one'), bay('two')])
    expect(next.bays.map((b) => b.name)).toEqual(['one', 'two'])
    expect(next.active).toBe(0)
  })
})

describe('write and undo', () => {
  it('restores previous values, removing keys that were absent', () => {
    const s = mem({ a: '1' })
    const snap = write(s, { a: 2, b: 'x' })
    expect(s.getItem('a')).toBe('2')
    expect(undo(s, snap)).toBe(true)
    expect(s.getItem('a')).toBe('1')
    expect(s.getItem('b')).toBeNull()
  })
  it('refuses to undo after the value was edited elsewhere', () => {
    const s = mem()
    const snap = write(s, { a: 2 })
    s.setItem('a', '3')
    expect(undo(s, snap)).toBe(false)
    expect(s.getItem('a')).toBe('3')
  })
  it('rolls back a write that fails half way', () => {
    const s = mem({ a: '1' })
    const failing = { ...s, setItem: (k: string, v: string) => { if (k === 'b') throw new Error('quota'); s.setItem(k, v) } }
    expect(() => write(failing, { a: 2, b: 3 })).toThrow('quota')
    expect(s.getItem('a')).toBe('1')
  })
})

describe('readSaveRecord', () => {
  it('reads a valid record and rejects junk', () => {
    expect(readSaveRecord(JSON.stringify({ fileName: 'save_0.es3', at: 1, items: 2, bays: 1 }))?.fileName).toBe('save_0.es3')
    expect(readSaveRecord('{bad')).toBeNull()
    expect(readSaveRecord(JSON.stringify({ fileName: 3 }))).toBeNull()
  })
})

describe('nextBayStore with the shop floor', () => {
  it('stores the floor parts beside the bays, so auto-arrange can offer them', () => {
    const pb = { uid: 'pb', catalogId: 'powerblock', name: 'PowerBloc', w: 2, h: 2, x: 0, y: 0, rot: 0 as const, kind: 'bloc' as const }
    const s = nextBayStore([{ name: 'Bay', w: 4, h: 4, items: [] }], [pb])
    expect(s.floor).toEqual([pb])
    expect(nextBayStore([{ name: 'Bay', w: 4, h: 4, items: [] }]).floor).toBeUndefined()
  })
})

describe('staleImport', () => {
  it('asks for a reload only when an import predates the current importer', () => {
    expect(staleImport(null)).toBe(false)
    expect(staleImport({ fileName: 'a', at: 1, items: 0, bays: 0 })).toBe(true)
    expect(staleImport({ fileName: 'a', at: 1, items: 0, bays: 0, v: IMPORT_VERSION })).toBe(false)
  })
})
