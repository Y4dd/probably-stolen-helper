// Reference data for Probably Stolen. Every stat carries the key of the page it came from (see SOURCES).
// Descriptions are our own words. Where sources disagree the stat is marked unverified and the other value
// is given in `note`. Footprints are in inventory cells (W x H) and mostly come from a single source (bloxodes).

export const SOURCES = {
  wikilyJunker: {
    title: 'Wikily: The Junker Update patch notes (Dec 11, 2026)',
    url: 'https://wikily.gg/probably-stolen/patches/the-junker-update-restocked-reloaded',
  },
  bloxodes: {
    title: 'Bloxodes wiki: Machines (updated 2026-11-17)',
    url: 'https://bloxodes.com/wiki/probably-stolen/machines',
  },
  treyex: {
    title: 'Treyex Gaming: Machinery guide (prices, uses, upgrades)',
    url: 'https://www.treyexgaming.com/?p=19385',
  },
  keengamer: {
    title: 'KeenGamer: Complete walkthrough and beginner tips',
    url: 'https://www.keengamer.com/articles/guides/probably-stolen-complete-walkthrough-beginner-tips/',
  },
  wikilyRuined: {
    title: 'Wikily: Ruined machines',
    url: 'https://wikily.gg/probably-stolen/ruined-machines',
  },
  whisperJunker: {
    title: 'Whisper of the House: Junker guide',
    url: 'https://www.whisperofthehouse.com/probably-stolen/junker',
  },
  tposeJoe: {
    title: 'TPOS Gaming: Joe Wild favor and perks',
    url: 'https://tposegaming.com/?p=23786',
  },
  gdJackson: {
    title: 'Gaming Deputy: Dr. Jackson guide (French)',
    url: 'https://www.gamingdeputy.com/france/probably-stolen-dr-jackson-emplacement-stock-prix/',
  },
  gamewithBay: {
    title: 'GameWith: Machine Bay (Expanded) (Korean)',
    url: 'https://gamewith.ai/probably-stolen/ko/items/machine-bay-expanded',
  },
  gamewithCell: {
    title: 'GameWith: Energy Cell (Korean)',
    url: 'https://gamewith.ai/probably-stolen/ko/items/energy-cell',
  },
} as const

export type SourceKey = keyof typeof SOURCES

export const CATEGORIES = [
  'Production',
  'Store & security',
  'Power',
  'Storage',
  'Plants & genetics',
  'Water, wine & chemistry',
  'Animals & fish',
  'Vendor',
  'Salvage',
  'Item',
] as const
export type Category = (typeof CATEGORIES)[number]

export const STAT_KEYS = ['footprint', 'cost', 'power', 'output', 'obtain'] as const
export type StatKey = (typeof STAT_KEYS)[number]
export const STAT_LABELS: Record<StatKey, string> = {
  footprint: 'Footprint',
  cost: 'Cost',
  power: 'Power / night',
  output: 'Produces / does',
  obtain: 'Where to get',
}

export interface Stat {
  value: string
  src: SourceKey
  unverified?: boolean
  note?: string
  edited?: boolean // set at runtime when the user overrides the value
}

export interface Entry {
  id: string
  name: string
  category: Category
  description: string
  src: SourceKey
  stats: Partial<Record<StatKey, Stat>>
}

const b = (value: string, extra: Partial<Stat> = {}): Stat => ({ value, src: 'bloxodes', ...extra })

export const ENTRIES: Entry[] = [
  // Production
  {
    id: 'furnace',
    name: 'Furnace',
    category: 'Production',
    description: 'Smelts scrap or ore into metal ingots overnight. Usually the first machine Dr. Jackson offers.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('200 Credits'),
      power: b('8 kJ per smelt (1 smelt/night)', {
        note: 'A real save stores 8 as its base draw (Dec 2026); modules change it. One Junker run report saw 6 kJ/night (whisperJunker).',
      }),
      output: b('2 Scrap Metal or Metal Ore -> 1 Metal Ingot; Junk Processing Module: 6 Junk -> 4 Scrap Metal'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: '3d-printer',
    name: '3D Printer',
    category: 'Production',
    description: 'Prints whatever its loaded chip allows: gun parts, magazines, sights, melee weapons, small bottles.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('350 Credits'),
      power: b('8 kJ'),
      output: b('Chip-selected items at 24 work/night'),
      obtain: b('Retired Gunsmith (network upgrade, 650 Credits)'),
    },
  },
  {
    id: 'desequencer',
    name: 'Cryptographic Desequencer',
    category: 'Production',
    description: 'Converts access cards into single-use keycards for different station departments.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('350 Credits'),
      power: b('10 kJ'),
      output: b('Disposable keycards at 33 work/night'),
      obtain: b('Dr. Jackson'),
    },
  },
  // Store & security
  {
    id: 'alarm',
    name: 'Alarm System',
    category: 'Store & security',
    description: 'Arms itself overnight when powered and may stop a burglary.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('150 Credits'),
      power: b('4 kJ'),
      output: b('51% base chance to stop a burglary'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: 'mirage',
    name: 'Mirage Projector',
    category: 'Store & security',
    description: 'Boosts how attractive the store looks to passers-by on the next day.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('400 Credits'),
      power: b('16 kJ'),
      output: b('+100 street attractiveness next day'),
      obtain: b('Dr. Jackson from day 10'),
    },
  },
  {
    id: 'vending-machine',
    name: 'Vending Machine',
    category: 'Store & security',
    description: 'Sells eligible stock overnight and holds the takings.',
    src: 'bloxodes',
    stats: {
      footprint: b('4 x 7'),
      cost: b('1,200 Credits (Joe Wild network upgrade)'),
      power: b('2 kJ + 1 kJ per capacity upgrade'),
      output: b('Overnight sales'),
      obtain: b('Network upgrade; Landlord may offer it for +150 weekly rent'),
    },
  },
  {
    id: 'vending-fountain',
    name: 'Vending Fountain',
    category: 'Store & security',
    description: 'Bottles and sells water overnight from its quality slots.',
    src: 'bloxodes',
    stats: {
      footprint: b('4 x 7'),
      cost: b('1,200 Credits (Joe Wild network upgrade)'),
      power: b('2 kJ + 1 kJ per two upgrades'),
      output: b('Overnight bottled water sales'),
      obtain: b('Network upgrade; Landlord may offer it for +150 weekly rent'),
    },
  },
  {
    id: 'aug-scanner',
    name: 'Aug Scanner',
    category: 'Store & security',
    description: 'Checks whether the current customer is augmented.',
    src: 'treyex',
    stats: {
      cost: { value: '200 Credits', src: 'treyex' },
      power: { value: '25 kJ per use', src: 'treyex' },
    },
  },
  // Power
  {
    id: 'reactor',
    name: 'Makeshift Micro Nuclear Reactor',
    category: 'Power',
    description: 'Runs the store while its integrity holds and trickle-charges neighbouring cells. Blows up at zero.',
    src: 'bloxodes',
    stats: {
      footprint: b('5 x 3'),
      power: b('Charges adjacent cells 1-4 kJ; loses 18 integrity/night before upgrades'),
      output: b('Store power while integrity > 25'),
      obtain: b('Makeshift Reactor perk (then Dr. Jackson)'),
    },
  },
  {
    id: 'recharger',
    name: 'Recharger',
    category: 'Power',
    description: 'Recharges energy cells placed inside it, as long as store power is on.',
    src: 'bloxodes',
    stats: {
      footprint: b('4 x 2'),
      cost: b('150 Credits'),
      power: b('Gives 3 kJ per cell (6 kJ with Commercial Grade PSU)'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: 'powerbloc',
    name: 'PowerBloc',
    category: 'Power',
    description: 'Charges cells and machine batteries touching its sides, in the same container, while power is paid.',
    src: 'bloxodes',
    stats: {
      footprint: b('2 x 2'),
      cost: b('200 Credits'),
      power: b('Gives 2 kJ to each adjacent target (4 kJ with Commercial Grade PSU)'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: 'current-converter',
    name: 'Current Converter',
    category: 'Power',
    description: 'Powers one machine straight from the Lower Levels grid, paid per kJ.',
    src: 'bloxodes',
    stats: {
      footprint: b('1 x 2'),
      cost: b('300 Credits'),
      power: b('1.5 Credits per kJ used (less with Power Line Hijack)'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: 'turbo-charger',
    name: 'Advanced Turbo Charger',
    category: 'Power',
    description: 'Once fully charged, gives another machine one extra operation per day.',
    src: 'treyex',
    stats: {
      cost: { value: '300 Credits', src: 'treyex' },
      power: { value: '5 kJ', src: 'treyex' },
      output: { value: '+1 daily operation for a machine at 15/15 charge', src: 'treyex' },
    },
  },
  // Storage
  {
    id: 'hoppers',
    name: 'Intake and Outlet Hoppers',
    category: 'Storage',
    description: 'A linked pair that moves chosen items from one inventory to another.',
    src: 'bloxodes',
    stats: {
      footprint: b('2 x 2 each'),
      cost: b('300 Credits each'),
      power: b('None'),
      obtain: b('Dr. Jackson from day 21'),
    },
  },
  {
    id: 'storage-coordinator',
    name: 'Storage Coordinator',
    category: 'Storage',
    description: 'Groups containers and machines into hotkey presets.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('400 Credits'),
      power: b('None'),
      obtain: b('Dr. Jackson after day 14'),
    },
  },
  {
    id: 'machine-bay-expanded',
    name: 'Machine Bay (Expanded)',
    category: 'Storage',
    description: 'Container for machines. Its footprint below is the bay item itself, not its inner grid.',
    src: 'gamewithBay',
    stats: {
      footprint: { value: '4 x 4 (item size)', src: 'gamewithBay' },
      cost: { value: '1,200 Credits base', src: 'gamewithBay' },
      obtain: { value: 'Dr. Jackson; Monday special stock', src: 'gamewithBay' },
    },
  },
  // Plants & genetics
  {
    id: 'hydroponics',
    name: 'Hydroponic System',
    category: 'Plants & genetics',
    description: 'Grows one seed into a crop such as Nutrifruit, BloomBerry, Coffee Beans or Hydroreed Filters.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 4'),
      cost: b('300 Credits'),
      power: b('8 kJ'),
      output: b('Crop from seed at 8 work/night'),
      obtain: b('Dr. Jackson; Retired Farmer'),
    },
  },
  {
    id: 'dna-manipulator',
    name: 'DNA Manipulator',
    category: 'Plants & genetics',
    description: 'Copies seed traits onto DNA data disks and back onto seeds.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('1,000 Credits'),
      power: b('12 kJ'),
      output: b('Trait copy at 10 work/night'),
      obtain: b('Dr. Jackson; Plant Genetics kit'),
    },
  },
  // Water, wine & chemistry
  {
    id: 'water-purifier',
    name: 'Water Purifier',
    category: 'Water, wine & chemistry',
    description: 'Cleans contaminants out of the water in its container a little more each night.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 4'),
      cost: b('250 Credits', { note: 'Older guide: 300 (treyex); hotfix 1.0.0.5 set 250 (gdJackson).' }),
      power: b('4 kJ', { note: 'A real save stores 4 as its base draw (Dec 2026); modules change it. Older guide: 5 kJ (treyex).' }),
      output: b('Raises water purity over nights'),
      obtain: b('Dr. Jackson with Water Trading; Retired Water Merchant'),
    },
  },
  {
    id: 'moisture-farm',
    name: 'Moisture Farm',
    category: 'Water, wine & chemistry',
    description: 'Pulls Ghostwater out of the station air into a container.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('350 Credits', { note: 'Older guide: 225 (treyex); hotfix 1.0.0.2 set 350 (gdJackson).' }),
      power: b('6 kJ', { unverified: true, note: 'Older guide: 4 kJ (treyex).' }),
      output: b('Up to 850 mL Ghostwater/night', {
        unverified: true,
        note: 'Other guides say about 1,000 mL (treyex, keengamer).',
      }),
      obtain: b('Dr. Jackson with Water Trading; Retired Water Merchant'),
    },
  },
  {
    id: 'bottle-printer',
    name: 'Bottle Printer',
    category: 'Water, wine & chemistry',
    description: 'Prints empty water bottles on the spot; bigger sizes are unlocked with Electronic Parts.',
    src: 'bloxodes',
    stats: {
      footprint: b('2 x 3'),
      cost: b('100 Credits'),
      power: b('4, 5 or 9 kJ per bottle (small, standard, large)', { src: 'wikilyJunker' }),
      output: b('Small, Standard or Large bottles'),
      obtain: b('Dr. Jackson with Water Trading'),
    },
  },
  {
    id: 'fridge',
    name: 'Fridge',
    category: 'Water, wine & chemistry',
    description: 'Chills drinks and freezes treats so they sell for more.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('100 Credits'),
      power: b('2 kJ'),
      output: b('Chilled drinks +20%, frozen ice cream +25%, ice-cold Nudka +25%'),
      obtain: b('Dr. Jackson'),
    },
  },
  {
    id: 'agewell',
    name: 'AgeWell',
    category: 'Water, wine & chemistry',
    description: 'Ages finished BloomBerry Wine faster, adding value per bottle.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('350 Credits'),
      power: b('24 kJ'),
      output: b('+1 aging step/night (+3 Credits per bottle per step)'),
      obtain: b('Dr. Jackson with Retired Winemaker'),
    },
  },
  {
    id: 'evaporator',
    name: 'Evaporator',
    category: 'Water, wine & chemistry',
    description: 'Boils off water, alcohol or Lipobond Agent and can collect the distillate.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('300 Credits'),
      power: b('6 kJ'),
      output: b('Evaporates up to 300 mL'),
      obtain: b('Retired Chemist or Retired Water Merchant'),
    },
  },
  {
    id: 'blender',
    name: 'Blender',
    category: 'Water, wine & chemistry',
    description: 'Turns solid items into liquid instantly; some is lost without chemical modules.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('200 Credits'),
      power: b('None'),
      output: b('Liquid from solids (35% loss without modules)'),
      obtain: b('Retired Chemist'),
    },
  },
  {
    id: 'heating-plate',
    name: 'Heating Plate',
    category: 'Water, wine & chemistry',
    description: 'Heats liquids for chemistry recipes.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('250 Credits'),
      power: b('None'),
      output: b('99 C default, up to 160 C with modules'),
      obtain: b('Retired Chemist'),
    },
  },
  {
    id: 'chem-finisher',
    name: 'Chem Finisher',
    category: 'Water, wine & chemistry',
    description: 'Presses a dried solution into the final pill, powder or injector.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('300 Credits'),
      power: b('None'),
      output: b('Dream Dust, Nightmare Dust, Caffeine, Zyanide, Phanta Pill and more'),
      obtain: b('Retired Chemist'),
    },
  },
  // Animals & fish
  {
    id: 'animal-cage',
    name: 'Animal Cage',
    category: 'Animals & fish',
    description: 'Houses rats, which eat, breed and grow overnight.',
    src: 'bloxodes',
    stats: {
      footprint: b('4 x 3'),
      cost: b('250 Credits'),
      power: b('None'),
      obtain: b('Retired Rat Rancher; Ranching kit'),
    },
  },
  {
    id: 'feed-dispenser',
    name: 'Livestock Feed Dispenser',
    category: 'Animals & fish',
    description: 'Stores food as calories and feeds the cage or tank it serves.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('300 Credits'),
      power: b('None'),
      output: b('Holds up to 40,000 kcal'),
      obtain: b('Retired Rat Rancher / Aquafarmer; Dr. Jackson with Aquaculture'),
    },
  },
  {
    id: 'auto-butcher',
    name: 'Auto Butcher',
    category: 'Animals & fish',
    description: 'Processes matching rats or fish into meat, fillets, roe and other parts.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 3'),
      cost: b('400 Credits'),
      power: b('None'),
      output: b('Cuts, fillets, Caviar, Sturgeon Roe, Tilapia Skin Grafts'),
      obtain: b('Retired Rat Rancher / Aquafarmer; Dr. Jackson with Ranching or Aquaculture'),
    },
  },
  {
    id: 'ras',
    name: 'Recirculating Aquaculture System',
    category: 'Animals & fish',
    description: 'Fish tank that raises Tilapia, Eel, Electric Eel or Sturgeon from fry.',
    src: 'bloxodes',
    stats: {
      footprint: b('4 x 3'),
      cost: b('300 Credits'),
      power: b('5 kJ base, +2 per column, +3 per row, -2 per Electronic Parts upgrade (min 1)'),
      output: b('Fry -> juvenile fish'),
      obtain: b('Aquaculture kit; Dr. Jackson; Retired Aquafarmer'),
    },
  },
  {
    id: 'cleaner-robot',
    name: 'Cleaner Robot',
    category: 'Animals & fish',
    description: 'Collects animal droppings from a cage; an upgrade lets it burn them instead.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 2'),
      cost: b('250 Credits'),
      power: b('None', { unverified: true, note: 'Other guide: 4 kJ per use, 8 in Incinerator Mode (treyex).' }),
      obtain: b('Retired Rat Rancher'),
    },
  },
  {
    id: 'mouse-trap',
    name: 'Mouse Trap',
    category: 'Animals & fish',
    description: 'Catches one young rat overnight; a cheap way to start a rat colony.',
    src: 'bloxodes',
    stats: {
      footprint: b('3 x 1'),
      cost: b('50 Credits'),
      power: b('None'),
      output: b('1 rat (usually 3-7 days old)'),
      obtain: b("Dr. Jackson's tools (rare); Dumping Ground"),
    },
  },
  // Vendors
  {
    id: 'dr-jackson',
    name: 'Dr. Jackson',
    category: 'Vendor',
    description:
      'Inventor who sells most machines, power gear, bays, tools and modules. Stock rotates; you can also visit his workshop at night.',
    src: 'gdJackson',
    stats: {
      obtain: {
        value: 'First shop visit day 6 (Apprentice), usually Fridays; workshop via Leave Store at night',
        src: 'gdJackson',
        note: 'Another page lists Friday visits from day 12 (gamewithCell).',
      },
      output: { value: 'Margin 15% on Normal (since hotfix 1.0.0.2)', src: 'gdJackson' },
    },
  },
  {
    id: 'joe-wild',
    name: 'Joe Wild',
    category: 'Vendor',
    description:
      'Network operator whose upgrades unlock professions, suppliers, store perks and the vending machines. Guides price upgrades in Credits; his Favor also matters.',
    src: 'tposeJoe',
    stats: {
      obtain: { value: 'Appears day 4 (theft insurance); business card day 7', src: 'tposeJoe' },
      output: {
        value: 'Favor at start: 300 Cozy / 200 Normal / 100 Hard / 0 Challenge',
        src: 'tposeJoe',
      },
    },
  },
  {
    id: 'retired-junker',
    name: 'Retired Junker',
    category: 'Vendor',
    description: 'Sells salvage tools, the Deconstructor, a basic Module Extractor and the Junker sign.',
    src: 'wikilyRuined',
    stats: {
      obtain: { value: 'Day after Ruined Machine Scrapping I, then Mondays from day 8', src: 'wikilyRuined' },
    },
  },
  // Salvage
  {
    id: 'ruined-machines',
    name: 'Ruined Machines',
    category: 'Salvage',
    description:
      'Broken machines to strip for parts, modules, cells and materials. Opening anything drops their resale value to 0; anti-tamper devices can wreck connected parts.',
    src: 'wikilyRuined',
    stats: {
      footprint: { value: 'Grid: small 9 x 7, medium 10 x 8, large 11 x 9', src: 'wikilyRuined' },
      cost: { value: 'Value: 150 / 300 / 500 Credits', src: 'wikilyRuined' },
      output: {
        value: 'Dismantle yields 2 Junk + 1 Scrap Metal + 1 Wire per size step; contents destroyed',
        src: 'wikilyRuined',
      },
      obtain: { value: 'Scavenger (Junker sign), Dumping Ground, Joe Wild Scrapping upgrades', src: 'wikilyRuined' },
    },
  },
  {
    id: 'scrapping-upgrades',
    name: 'Ruined Machine Scrapping I-III',
    category: 'Salvage',
    description: 'Joe Wild network upgrades that unlock bigger ruined machines and the Junker sign plus starter tools.',
    src: 'wikilyRuined',
    stats: {
      cost: {
        value: 'I 350, II 400, III 600 Credits',
        src: 'wikilyRuined',
        unverified: true,
        note: 'TPOS Gaming lists Scrapping at 300 (tposeJoe).',
      },
    },
  },
  {
    id: 'deconstructor',
    name: 'Deconstructor',
    category: 'Salvage',
    description: 'Strips a ruined machine overnight without the manual risk.',
    src: 'whisperJunker',
    stats: {
      cost: { value: '1,200 Credits base (101-Rev5)', src: 'whisperJunker' },
      power: { value: '12 kJ', src: 'whisperJunker' },
      obtain: { value: 'Retired Junker', src: 'wikilyRuined' },
    },
  },
  {
    id: 'module-programmer',
    name: 'Module Programmer',
    category: 'Production',
    description: 'A tool for machine modules, added in the Junker Update. It runs on an energy cell, so it can sit in a Machine Bay by PowerBlocs.',
    src: 'wikilyJunker',
    stats: {
      footprint: { value: '3 x 3', src: 'wikilyJunker', note: 'Read from a real save (Dec 2026).' },
      power: { value: '24 kJ', src: 'wikilyJunker', note: 'Base draw read from a real save (Dec 2026).' },
    },
  },
  {
    id: 'scrap-compactor',
    name: 'Scrap Compactor',
    category: 'Salvage',
    description: 'Packs Junk or Scrap Metal into blocks of up to 20; also works as a plasma cutter and pry tool.',
    src: 'whisperJunker',
    stats: {
      cost: { value: '250 Credits base (101-Rev5)', src: 'whisperJunker' },
      output: { value: '+10% Dumping Ground Scrap Metal while carried', src: 'whisperJunker' },
    },
  },
  {
    id: 'salvage-tools',
    name: 'Screwdriver / Wire Cutter / Plasma Cutter',
    category: 'Salvage',
    description:
      'Basic salvage kit: screws out, wires cut, panels and casing cut. Pull valuables before cutting the casing.',
    src: 'wikilyRuined',
    stats: {
      output: {
        value: 'Screw: 25% Metal Screws; wire: 35% Wire; panel: 1 Scrap Metal',
        src: 'wikilyRuined',
      },
      obtain: { value: 'Junker specialization; Retired Junker', src: 'whisperJunker' },
    },
  },
  // Items
  {
    id: 'energy-cell',
    name: 'Energy Cell',
    category: 'Item',
    description: 'Basic rechargeable cell that powers most machines. Charge it with a Recharger or PowerBloc.',
    src: 'gamewithCell',
    stats: {
      footprint: { value: '1 x 2', src: 'gamewithCell' },
      cost: { value: '110 Credits base when full', src: 'gamewithCell' },
      obtain: { value: 'Dr. Jackson, Supplier, Scavenger, salvage', src: 'gamewithCell' },
    },
  },
  {
    id: 'water-testing',
    name: 'Water Testing Kit / AquaScan',
    category: 'Item',
    description: 'Check water purity: the kit uses single-use strips, the AquaScan is reusable and more detailed.',
    src: 'keengamer',
    stats: {
      output: {
        value: 'Grades: Pure >= 99.9%, High-Quality 99%, Basewater 98%, Ghostwater 96%, Rustwater 90%, Gutterflow < 90%',
        src: 'keengamer',
      },
    },
  },
]
