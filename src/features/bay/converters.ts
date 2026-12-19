// "Swap Current Converters for cells" (Machine Bay option, off by default). A machine on a Current Converter is
// paid per kJ from the grid. With the option on, auto-arrange treats it as a battery machine that draws the same, so
// the search tries to feed it with PowerBlocs; afterwards we say whether the layout feeds it fully, and which loose
// cell to fit in place of the converter.
import { kjPerBloc, scoreBay, type Bay, type BayItem } from './model'

/** Converter machines as battery machines, for the search. */
export const asBattery = (items: BayItem[]): BayItem[] =>
  items.map((it) => (it.converter ? { ...it, kind: 'target', need: it.converter.draw } : it))

/** Back as the shop holds them (converter fitted, nothing to charge), so Apply stores the real parts. */
export const asConverter = (items: BayItem[]): BayItem[] =>
  items.map((it) => {
    if (!it.converter) return it
    const { need: _need, ...rest } = it
    return { ...rest, kind: 'other' }
  })

const isLooseCell = (it: BayItem) => it.kind === 'target' && !it.need && !it.converter && /energy.?(cell|credit)/i.test(it.catalogId)

export type ConverterSwap = {
  machine: BayItem
  bay: string
  draw: number
  /** kJ a night the layout's PowerBlocs give it once a cell is fitted. */
  supply: number
  /** Credits a night the converter costs now. */
  credits: number
  /** Loose cell to fit instead of the converter (fewest PowerBlocs on it, then the fullest); null = none spare. */
  cell: { item: BayItem; bay: string; blocs: number } | null
}

/** For each converter machine in these (arranged) bays: what the layout gives it, and the cell to fit. */
export function converterSwaps(bays: Bay[]): ConverterSwap[] {
  const out: ConverterSwap[] = []
  const loose: { item: BayItem; bay: string; blocs: number }[] = []
  for (const b of bays) {
    const { charged } = scoreBay({ ...b, items: asBattery(b.items) })
    for (const it of b.items) {
      if (isLooseCell(it)) loose.push({ item: it, bay: b.name, blocs: charged.get(it.uid) ?? 0 })
      if (!it.converter) continue
      const supply = (charged.get(it.uid) ?? 0) * kjPerBloc(b)
      out.push({ machine: it, bay: b.name, draw: it.converter.draw, supply, credits: Math.round(it.converter.draw * it.converter.rate), cell: null })
    }
  }
  loose.sort((a, b) => a.blocs - b.blocs || (b.item.charge?.now ?? 0) - (a.item.charge?.now ?? 0))
  // fully fed machines get a cell first; each cell goes to one machine
  for (const s of out.filter((s) => s.supply >= s.draw)) s.cell = loose.shift() ?? null
  return out
}

/**
 * Auto-arrange runs with and without the converter machines fed. The swap is worth it only if the layout feeds every
 * converter machine fully and machines with batteries get no less than in the layout without the swap.
 * fed: kJ a night reaching battery machines in each layout. Returns which layout to show (the searches are random,
 * so the fed-converters one can still be better for the others), whether to swap, and what to say.
 */
export function chooseSwap(fedOff: number, fedOn: number, swaps: ConverterSwap[], bays: Bay[]): { use: 'off' | 'on'; swap: boolean; say: string[] } {
  const all = swaps.every((s) => s.supply >= s.draw)
  if (all && fedOn >= fedOff) return { use: 'on', swap: true, say: swaps.map((s) => swapSay(s, bays)) }
  const where = (s: ConverterSwap) => (String(s.machine.uid).startsWith('floor:') ? ' (on the shop floor)' : bays.length > 1 ? ` (${s.bay})` : '')
  return {
    use: fedOn > fedOff ? 'on' : 'off',
    swap: false,
    say: swaps.map((s) => s.supply < s.draw
      ? swapSay(s, bays)
      : `${s.machine.name}${where(s)}: a layout feeds it all ${s.draw} kJ, so a cell could replace its Current Converter (about ${s.credits} credits a night saved), but your other machines would get ${fedOff - fedOn} kJ a night less. The layout shown keeps the converter.`),
  }
}

/** One sentence per converter machine, for the proposal. */
export function swapSay(s: ConverterSwap, bays: Bay[]): string {
  const where = String(s.machine.uid).startsWith('floor:') ? ' (on the shop floor)' : bays.length > 1 ? ` (${s.bay})` : ''
  if (s.supply < s.draw)
    return `${s.machine.name}${where}: keep its Current Converter. The best layout found gives it only ${s.supply} of the ${s.draw} kJ it draws a night.`
  const cell = s.cell
    ? `fit the ${s.cell.item.name}${s.cell.item.charge ? ` at ${s.cell.item.charge.now}/${s.cell.item.charge.max} kJ` : ''}${String(s.cell.item.uid).startsWith('floor:') ? ' from the shop floor' : bays.length > 1 ? ` from ${s.cell.bay}` : ''}${s.cell.blocs ? ` (it loses ${s.cell.blocs} PowerBloc side${s.cell.blocs > 1 ? 's' : ''} of charging)` : ''}`
    : 'fit an Energy Cell (none spare in your bays, so buy one)'
  return `${s.machine.name}${where}: swap its Current Converter for a cell: ${cell}. PowerBlocs give it ${s.supply} kJ a night for the ${s.draw} it draws, ${s.supply - s.draw} to spare, and you stop paying about ${s.credits} credits a night.`
}

/** The bays after the swaps: each machine holds its cell (a battery machine now) and that loose cell leaves the bay. */
export function applySwaps(bays: Bay[], swaps: ConverterSwap[]): Bay[] {
  const key = (bay: string, uid: string) => `${bay}\n${uid}`
  const fitted = new Map(swaps.map((s) => [key(s.bay, s.machine.uid), s]))
  const gone = new Set(swaps.flatMap((s) => (s.cell ? [key(s.cell.bay, s.cell.item.uid)] : [])))
  return bays.map((b) => ({
    ...b,
    items: b.items.filter((it) => !gone.has(key(b.name, it.uid))).map((it) => {
      const s = fitted.get(key(b.name, it.uid))
      if (!s) return it
      const { converter: _c, ...rest } = it
      return { ...rest, kind: 'target', need: s.draw, ...(s.cell?.item.charge && { charge: s.cell.item.charge }) }
    }),
  }))
}
