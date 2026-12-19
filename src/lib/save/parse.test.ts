import { describe, expect, it } from 'vitest'
import { category, footprint, parseSave, quoteBareKeys, SaveError } from './parse'
import { normalizeStore } from '../../features/bay/model'

// Tiny hand-made fixture in the save's shape. All values are made up.
const shape = (w: number, h: number, x = 0, y = 0, o = 0, data?: number[]) => ({
  itemShape: { '<width>k__BackingField': w, '<height>k__BackingField': h, ...(data && { data }) },
  itemModifiedShape: { '<minX>k__BackingField': x, '<minY>k__BackingField': y, '<orientation>k__BackingField': o },
})
const feat = (id: string) => ({ '<identifier>k__BackingField': id, valueEnabled: true })
const val = (id: string, v: number | string) => ({ ...feat(id), ...(typeof v === 'number' ? { valueInt: v } : { internalValueString: v }) })
const mod = (p: number, q: number, ...fx: string[]) => ({
  _values: [val('MODULE_TYPE', 'MODULE_TYPE_UNIVERSAL'), val('BONUS_PERCENTAGE_PERFORMANCE_INT', p), val('BONUS_PERCENTAGE_QUALITY_INT', q), ...fx.map((f, i) => val(`MODULE_EFFECT${i + 1}_TAG`, f))],
})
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
    item('root', 'save_bag', 'Bag', { childItems: ['bay', 'loose', 'spare', 'floorpb', 'floorbox'] }),
    item('floorpb', 'powerblock', 'PowerBloc', { ...shape(2, 2, 7, 5), _keys: [feat('MACHINE')] }),
    item('floorbox', 'storage_coordinator', 'Storage Coordinator', { _keys: [feat('MACHINE'), feat('STORAGE_COORDINATOR_TAG')] }),
    item('bay', 'machine_bay_ext', 'Machine Bay (Expanded)', { childItems: ['pb', 'hydro', 'cell', 'conv', 'mod', 'mirage'] }),
    item('pb', 'powerblock', 'PowerBloc', shape(2, 2, 0, 0)),
    item('hydro', 'hydroponic', 'Hydroponic System', { ...shape(3, 4, 2, 0, 3), _keys: [feat('MACHINE')], _values: [val('MODULE_UPGRADE_STAGE_INT', 1)], childItems: ['inner', 'm1', 'n1'] }),
    item('m1', 'system_module_performance', 'Performance Module', { ...shape(3, 2, 2, 0, 1, [1, 1, 1, 0, 0, 1]), ...mod(20, 0, 'MODULE_EFFECT_RECEIVER', 'MODULE_EFFECT_SOMETHING_NEW') }),
    item('n1', 'node_medium', 'Node', { ...shape(1, 2, 4, 1), ...mod(0, 0, 'NODE_EFFECT_SUPPORT') }),
    item('spare', 'system_module_quality', 'Quality Module', { ...shape(2, 2), ...mod(0, 8) }),
    item('inner', 'energy_credit', 'Energy Cell', { _keys: [feat('ENERGY_CELL')], _values: [val('power_source_item_energy', 62), val('power_source_item_max_energy', 250)] }),
    item('cell', 'energy_credit', 'Energy Cell', { ...shape(1, 2, 0, 2, 1), _keys: [feat('ENERGY_CELL')], _values: [val('power_source_item_energy', 100), val('power_source_item_max_energy', 100)] }),
    item('conv', 'current_converter', 'Current Converter', { ...shape(1, 2, 0, 3), _keys: [feat('power_source_item_energy')] }),
    item('mod', 'system_module_quality', 'Module', shape(3, 2, 6, 0, 0, [1, 1, 1, 0, 0, 1])),
    item('mirage', 'mirage_projector', 'Mirage Projector', { ...shape(3, 3, 6, 2), _keys: [feat('MACHINE')], _values: [val('machinery_drawn_power', 16)], childItems: ['mconv'] }),
    item('mconv', 'current_converter', 'Current Converter', { _keys: [feat('CURRENT_CONVERTER_TAG')], _values: [{ ...feat('CURRENT_CONVERTER_RATE_FLOAT'), valueFloat: 0.9999998807907104 }] }),
    item('loose', 'bottled_water', 'Water {1:"x"}', { unitCount: 3 }),
  ],
}

function fixture(version = 'VERSION 100-Rev13', psuState?: number) {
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
        ...(psuState !== undefined && { networkUpgrade: { COMMERCIAL_POWER: { id: 'COMMERCIAL_POWER', cost: 350, state: psuState } } }),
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

  it("reads each target's battery charge: a loose cell's own, a machine's installed cell", () => {
    const by = (uid: string) => save.bays[0].items.find((i) => i.uid === uid)
    expect(by('cell')?.charge).toEqual({ now: 100, max: 100 })
    expect(by('hydro')?.charge).toEqual({ now: 62, max: 250 })
    expect(by('conv')?.charge).toBeUndefined()
  })

  it('marks bays with the Commercial Grade PSU only when it was bought (state 2)', () => {
    expect(save.bays[0].psu).toBeUndefined()
    expect(parseSave(fixture(undefined, 1)).bays[0].psu).toBeUndefined()
    expect(parseSave(fixture(undefined, 2)).bays[0].psu).toBe(true)
    expect(normalizeStore({ bays: parseSave(fixture(undefined, 2)).bays, active: 0 }).bays[0].psu).toBe(true)
  })

  it('reads machine modules with their stats, traits and installed cells, and spare modules', () => {
    expect(save.machines).toHaveLength(1)
    const m = save.machines[0]
    expect(m).toMatchObject({ name: 'Hydroponic System', machineId: 'hydroponic-system', stage: 2 })
    const [perf, node] = m.modules
    expect(perf).toMatchObject({ kind: 'performance', stats: { p: 20, e: 0, q: 0 }, traits: ['receiver'], unknown: ['MODULE_EFFECT_SOMETHING_NEW'] })
    // the save turns anticlockwise: an L at 2,0 turned once stands upright with its foot to the right
    expect([...perf.placed].sort()).toEqual([[2, 0], [2, 1], [2, 2], [3, 0]])
    expect(node).toMatchObject({ kind: 'node-medium', traits: ['support-node'] })
    expect(save.spareModules.map((s) => s.kind)).toEqual(['quality'])
    // the bay's copy of the machine carries the same stats, so the Machine Bay can tell same-named machines apart, and storage keeps them
    expect(normalizeStore({ bays: [save.bays[0]], active: 0 }).bays[0].items.find((i) => i.uid === 'hydro')!.stats).toMatchObject({ p: expect.any(Number), e: 0, q: 0 })
  })

  it('reads the version and the nested inventory JSON', () => {
    expect(save.version).toBe('VERSION 100-Rev13')
    const water = save.inventory.find((i) => i.notes === 'Game id: bottled_water')!
    expect(water).toMatchObject({ name: 'Water {1:"x"}', quantity: 3, location: 'Shop floor' })
    expect(save.inventory.filter((i) => i.notes === 'Game id: powerblock').map((i) => i.location).sort()).toEqual(['Machine Bay (Expanded)', 'Shop floor'])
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

describe('machines on a Current Converter', () => {
  it('keeps their draw and the converter rate, without counting them as machines to charge', () => {
    const mirage = parseSave(fixture()).bays[0].items.find((i) => i.uid === 'mirage')!
    expect(mirage).toMatchObject({ kind: 'other', converter: { draw: 16, rate: 1 } })
    expect(mirage.need).toBeUndefined()
    // and the Machine Bay's storage keeps it
    expect(normalizeStore({ bays: parseSave(fixture()).bays, active: 0 }).bays[0].items.find((i) => i.uid === 'mirage')!.converter).toEqual({ draw: 16, rate: 1 })
  })
})

describe('the shop floor', () => {
  it('lists PowerBlocs, cells and machines lying on it, not storage or what sits inside bays', () => {
    const { floor } = parseSave(fixture())
    expect(floor.map((i) => i.uid)).toEqual(['floorpb'])
    expect(floor[0]).toMatchObject({ kind: 'bloc', x: 0, y: 0 })
  })
})

describe('inventory categories and places', () => {
  it('sorts items by their game tags, first match wins', () => {
    const k = (...tags: string[]) => ({ _keys: tags.map(feat) })
    expect(category(k('TOOL', 'WEAPON', 'MELEE_WEAPON'))).toBe('Tools') // crowbar
    expect(category(k('WEAPON', 'MELEE_WEAPON', 'HOUSEHOLD_GOOD'))).toBe('Store & security') // kitchen knife
    expect(category(k('TOOL', 'CURRENT_CONVERTER_TAG'))).toBe('Power')
    expect(category(k('MATERIAL', 'BASIC_MATERIAL', 'JUNK'))).toBe('Materials')
    expect(category(k('LIQUID_CONTAINER_TAG', 'CHEMICAL_INTENT_TAG'))).toBe('Chemicals')
    expect(category(k('MODULE', 'MODULE_TAG'))).toBe('Modules')
    expect(category(k('GAMBLERS_COIN_TAG'))).toBe('')
  })
  it('numbers two bays with the same name, so their contents are told apart', () => {
    const inv = {
      saveItems: [
        item('root', 'save_bag', 'Bag', { childItems: ['b1', 'b2'] }),
        item('b1', 'machine_bay_ext', 'Machine Bay (Expanded)', { childItems: ['x'] }),
        item('b2', 'machine_bay_ext', 'Machine Bay (Expanded)', { childItems: ['y'] }),
        item('x', 'powerblock', 'PowerBloc', shape(2, 2)),
        item('y', 'powerblock', 'PowerBloc', shape(2, 2)),
      ],
    }
    const s = parseSave(JSON.stringify({ playerStore: { value: { saveVersion: 'VERSION 100-Rev13', mainInvJSON: JSON.stringify(inv) } } }))
    expect(s.inventory.filter((i) => i.name === 'PowerBloc').map((i) => i.location).sort()).toEqual(['Machine Bay (Expanded) 1', 'Machine Bay (Expanded) 2'])
    expect(s.bays.map((b) => b.name)).toEqual(['Machine Bay (Expanded) 1', 'Machine Bay (Expanded) 2'])
  })
})

it('merges the same item in one place at its average worth', () => {
  const inv = { saveItems: [item('root', 'save_bag', 'Bag', { childItems: ['a', 'b'] }), item('a', 'junk', 'Junk', { unitValue: 10 }), item('b', 'junk', 'Junk', { unitValue: 30, unitCount: 3 })] }
  const s = parseSave(JSON.stringify({ playerStore: { value: { saveVersion: 'VERSION 100-Rev13', mainInvJSON: JSON.stringify(inv) } } }))
  expect(s.inventory).toMatchObject([{ quantity: 4, unitValue: 25 }])
})

it('gives same-named machines one save-order number in the bay, Modules and Where', () => {
  const m = (uuid: string, kids: string[] = []) => item(uuid, 'water_purifier', 'Water Purifier', { ...shape(3, 4, uuid === 'w1' ? 4 : 0, 0), _keys: [feat('MACHINE')], childItems: kids })
  const inv = {
    saveItems: [
      item('root', 'save_bag', 'Bag', { childItems: ['bay'] }),
      item('bay', 'machine_bay_ext', 'Machine Bay (Expanded)', { childItems: ['w1', 'w2'] }),
      m('w1', ['mod', 'filter']), m('w2', ['mod2']),
      item('mod', 'system_module_quality', 'Quality Module', { ...shape(2, 2), ...mod(0, 8) }),
      item('mod2', 'system_module_quality', 'Quality Module', { ...shape(2, 2), ...mod(0, 4) }),
      item('filter', 'water_filter', 'Water Filter'),
    ],
  }
  const s = parseSave(JSON.stringify({ playerStore: { value: { saveVersion: 'VERSION 100-Rev13', mainInvJSON: JSON.stringify(inv) } } }))
  expect(s.bays[0].items.map((i) => [i.uid, i.no])).toEqual([['w1', 1], ['w2', 2]])
  expect(s.machines.map((x) => x.name)).toEqual(['Water Purifier 1', 'Water Purifier 2'])
  expect(s.machines[0].machineId).toBe('water-purifier')
  expect(s.inventory.find((i) => i.name === 'Water Filter')!.location).toBe('Water Purifier 1')
})

it('notes what the save marks contraband, restricted or stolen, and keeps those apart from clean ones', () => {
  const inv = { saveItems: [item('root', 'save_bag', 'Bag', { childItems: ['a', 'b', 'c'] }),
    item('a', 'sec_keycard', 'Keycard', { _keys: [feat('CONTRABAND'), feat('CONTRABAND_LEVEL'), feat('STOLEN_TAG')], _values: [val('CONTRABAND_LEVEL', 2), val('STOLEN_VALUE_INT', 28)] }),
    item('b', 'sec_keycard', 'Keycard'),
    item('c', 'ammo', 'Ammo', { _keys: [feat('RESTRICTED_1')] })] }
  const s = parseSave(JSON.stringify({ playerStore: { value: { saveVersion: 'VERSION 100-Rev13', contrabandMarkupMid: 70, mainInvJSON: JSON.stringify(inv) } } }))
  expect(s.inventory.map((i) => i.notes)).toEqual(['Game id: sec_keycard · Contraband: Mid, sells +70% · Stolen, heat 28', 'Game id: sec_keycard', 'Game id: ammo · Restricted'])
})
