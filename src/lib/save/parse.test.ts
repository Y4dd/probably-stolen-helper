import { describe, expect, it } from 'vitest'
import { footprint, parseSave, quoteBareKeys, SaveError } from './parse'

// Tiny hand-made fixture in the save's shape. All values are made up.
const shape = (w: number, h: number, x = 0, y = 0, o = 0, data?: number[]) => ({
  itemShape: { '<width>k__BackingField': w, '<height>k__BackingField': h, ...(data && { data }) },
  itemModifiedShape: { '<minX>k__BackingField': x, '<minY>k__BackingField': y, '<orientation>k__BackingField': o },
})
const feat = (id: string) => ({ '<identifier>k__BackingField': id, valueEnabled: true })
const item = (uuid: string, identifier: string, name: string, extra: object = {}) => ({
  uuid,
  identifier,
  name,
  unitCount: 1,
  unitValue: 10,
  _keys: [],
  childItems: [],
  ...shape(1, 1),
  ...extra,
})

const mainInv = {
  saveItems: [
    item('root', 'save_bag', 'Bag', { childItems: ['bay', 'loose'] }),
    item('bay', 'machine_bay_ext', 'Machine Bay (Expanded)', { childItems: ['pb', 'hydro', 'cell', 'conv', 'mod'] }),
    item('pb', 'powerblock', 'PowerBloc', shape(2, 2, 0, 0)),
    item('hydro', 'hydroponic', 'Hydroponic System', { ...shape(3, 4, 2, 0, 3), _keys: [feat('MACHINE')], childItems: ['inner'] }),
    item('inner', 'energy_credit', 'Energy Cell', { _keys: [feat('ENERGY_CELL')] }),
    item('cell', 'energy_credit', 'Energy Cell', { ...shape(1, 2, 0, 2, 1), _keys: [feat('ENERGY_CELL')] }),
    item('conv', 'current_converter', 'Current Converter', { ...shape(1, 2, 0, 3), _keys: [feat('power_source_item_energy')] }),
    item('mod', 'system_module_quality', 'Module', shape(3, 2, 6, 0, 0, [1, 1, 1, 0, 0, 1])),
    item('loose', 'bottled_water', 'Water {1:"x"}', { unitCount: 3 }),
  ],
}

function fixture(version = 'VERSION 100-Rev13') {
  const json = JSON.stringify({
    playerStore: {
      __type: 'PlayerStore,Assembly-CSharp',
      value: {
        saveVersion: version,
        playerName: 'SECRET_PLAYER',
        storeName: 'SECRET_STORE',
        mainInvJSON: JSON.stringify(mainInv),
        soldInvJSON: JSON.stringify({ saveItems: [item('s', 'sold_save_bag', 'x', { childItems: ['t'] }), item('t', 'tv', 'Sold TV')] }),
        tracker: { __type: 'dict', value: { BAREKEY: { a: 1 } } },
      },
    },
  })
  return json.replace('"BAREKEY"', '-42')
}

describe('quoteBareKeys', () => {
  it('quotes bare numeric keys but leaves strings alone', () => {
    const src = '{12:{"a":"{3:4}, 5:6","b\\"7:":1}, -8 :2}'
    expect(quoteBareKeys(src)).toBe('{"12":{"a":"{3:4}, 5:6","b\\"7:":1}, "-8" :2}')
    expect(JSON.parse(quoteBareKeys(src))).toEqual({ 12: { a: '{3:4}, 5:6', 'b"7:': 1 }, '-8': 2 })
  })
  it('leaves numeric values in arrays alone', () => {
    expect(quoteBareKeys('{"a":[1,2,3]}')).toBe('{"a":[1,2,3]}')
  })
})

describe('parseSave', () => {
  const save = parseSave(fixture())

  it('reads the version and the nested inventory JSON', () => {
    expect(save.version).toBe('VERSION 100-Rev13')
    const water = save.inventory.find((i) => i.notes === 'Game id: bottled_water')!
    expect(water).toMatchObject({ name: 'Water {1:"x"}', quantity: 3, location: 'Shop floor' })
    expect(save.inventory.find((i) => i.notes === 'Game id: powerblock')!.location).toBe('Machine Bay (Expanded)')
    expect(save.inventory.find((i) => i.name === 'Sold TV')).toBeUndefined()
    expect(save.inventory.find((i) => i.notes === 'Game id: save_bag')).toBeUndefined()
  })

  it('extracts the bay with size, positions and kinds', () => {
    expect(save.bays).toHaveLength(1)
    const bay = save.bays[0]
    expect(bay).toMatchObject({ name: 'Machine Bay (Expanded)', w: 11, h: 14 })
    const by = Object.fromEntries(bay.items.map((b) => [b.uid, b]))
    expect(by.pb.kind).toBe('bloc')
    expect(by.hydro.kind).toBe('target') // machine with a cell installed
    expect(by.cell.kind).toBe('target')
    expect(by.conv.kind).toBe('other') // current converters are not charged
    expect(by.hydro).toMatchObject({ x: 2, y: 0, w: 3, h: 4, rot: 3 })
    expect(by.mod.cells).toEqual([[0, 0], [1, 0], [2, 0], [2, 1]])
    expect(by.pb.cells).toBeUndefined()
  })

  it('swaps width and height for odd rotations', () => {
    const by = Object.fromEntries(save.bays[0].items.map((b) => [b.uid, b]))
    expect(footprint(by.hydro)).toEqual({ w: 4, h: 3 })
    expect(footprint(by.cell)).toEqual({ w: 2, h: 1 })
    expect(footprint({ ...by.hydro, rot: 2 })).toEqual({ w: 3, h: 4 })
  })

  it('never returns identifying fields', () => {
    const out = JSON.stringify(save)
    expect(out).not.toContain('SECRET')
    expect(out).not.toMatch(/playerName|storeName/)
  })

  it('rejects unknown versions and non-saves in plain words', () => {
    expect(() => parseSave(fixture('VERSION 200-Rev1'))).toThrow(/game version this helper doesn't know/)
    expect(() => parseSave('PK\u0003\u0004binary')).toThrow(SaveError)
    expect(() => parseSave('{"settings":{}}')).toThrow(/no shop data/)
    expect(() => parseSave('{oops')).toThrow(/couldn't be read/)
  })
})
