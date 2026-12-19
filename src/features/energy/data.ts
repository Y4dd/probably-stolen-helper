// Sourced game numbers. Each entry links where it came from (community guides, Dec 2026).
// Anything not listed here is entered by the user.

const WIKILY_MACHINES = 'https://wikily.gg/probably-stolen/machines'
const WIKILY_CELLS = 'https://wikily.gg/probably-stolen/energy-cells'
const TPOSE_POWER = 'https://tposegaming.com/?p=24097'
const GAMEWITH_REACTOR = 'https://gamewith.ai/probably-stolen/en/items/makeshift-micro-nuclear-reactor'
const PRODIGY_REACTOR =
  'https://prodigygamers.com/2026/11/09/probably-stolen-makeshift-micro-reactor-guide-strategy-mechanics/'

export interface MachinePreset {
  name: string
  draw: number // kJ per night
  note?: string
  source: string
}

// Only machines with a single fixed draw. Bottle Printer (varies by bottle) and
// Recirculating Aquaculture System ("5 kJ and up") are left out.
export const MACHINE_PRESETS: MachinePreset[] = [
  { name: 'Furnace', draw: 8, note: 'per smelt, 1 smelt per night', source: WIKILY_MACHINES },
  { name: '3D Printer', draw: 8, note: 'while operating', source: TPOSE_POWER },
  { name: 'Cryptographic Desequencer', draw: 10, source: WIKILY_MACHINES },
  { name: 'Recycler', draw: 6, source: WIKILY_MACHINES },
  { name: 'Deconstructor', draw: 12, source: WIKILY_MACHINES },
  { name: 'Ammo Reloading Press', draw: 6, source: WIKILY_MACHINES },
  { name: 'Alarm System', draw: 4, source: TPOSE_POWER },
  { name: 'Mirage Projector', draw: 16, source: TPOSE_POWER },
  { name: 'Vending Machine', draw: 2, source: TPOSE_POWER },
  { name: 'Vending Fountain', draw: 2, source: WIKILY_MACHINES },
  { name: 'Hydroponic System', draw: 8, source: WIKILY_MACHINES },
  { name: 'DNA Manipulator', draw: 12, source: WIKILY_MACHINES },
  { name: 'Water Purifier', draw: 4, source: TPOSE_POWER },
  { name: 'Moisture Farm', draw: 6, note: 'base settings', source: TPOSE_POWER },
  { name: 'Fridge', draw: 2, source: TPOSE_POWER },
  { name: 'AgeWell', draw: 24, source: TPOSE_POWER },
  { name: 'Evaporator', draw: 6, source: WIKILY_MACHINES },
  { name: 'Module Programmer', draw: 24, note: 'base draw read from a save (MACHINERY_DRAWN_POWER_BASE); added in the Junker Update', source: 'https://wikily.gg/probably-stolen/patches/the-junker-update-restocked-reloaded' },
]

export interface CellPreset {
  name: string
  capacity: number // kJ
  note?: string
  source: string
}

export const CELL_PRESETS: CellPreset[] = [
  { name: 'Energy Cell', capacity: 100, source: WIKILY_CELLS },
  { name: 'Energy Cell (Mk. II)', capacity: 250, source: WIKILY_CELLS },
  { name: 'Self Charging Energy Cell', capacity: 100, note: 'also adds 4 kJ/night on its own', source: WIKILY_CELLS },
  { name: 'Disposable Battery', capacity: 1000, note: 'cannot be recharged', source: WIKILY_CELLS },
]

// Nightly kJ sources a user can add to a machine's "received" figure.
export const CHARGE_SOURCES = [
  { name: 'PowerBloc (edge-adjacent)', kj: '2, or 4 with Commercial Grade PSU; stacks per bloc', source: WIKILY_CELLS },
  { name: 'Makeshift reactor (adjacent)', kj: '1 to 4 by upgrade level', source: PRODIGY_REACTOR },
  { name: 'Self Charging Energy Cell', kj: '4 on its own', source: WIKILY_CELLS },
  { name: 'Electric Eel (aquaculture)', kj: '1 juvenile, 2 adolescent, 3 adult/elder', source: TPOSE_POWER },
]

export const REACTOR = {
  storePowerAbove: { value: 25, source: GAMEWITH_REACTOR },
  explodesAt: { value: 0, source: GAMEWITH_REACTOR },
  startIntegrity: { value: 100, source: TPOSE_POWER },
  baseLossPerNight: { value: 18, source: PRODIGY_REACTOR },
  lossCutPerUpgrade: { value: 1, note: 'per Electronic Parts (Common)', source: GAMEWITH_REACTOR },
  maxUpgrades: { value: 18, source: PRODIGY_REACTOR },
  // Output tiers (0-4: 1, 5-9: 2, 10-14: 3, 15-18: 4) come from one guide only; it says "energy units", read as kJ.
  outputTiersUnverified: { source: PRODIGY_REACTOR },
  repairs: { note: 'Scrap Metal +60; Junk +30 but max integrity -5', source: GAMEWITH_REACTOR },
}

export const POWER_SERVICE_NOTE = {
  note: 'Recharger and PowerBloc only charge while Power Service is paid, and not during blackouts.',
  source: WIKILY_CELLS,
}
