// Live figures for the tool list: read-only, from the same summary Tonight shows. Never writes, never recalculates anything itself.
import { headline, summarize, type Tone } from '../features/tonight/summary'
import { readBay } from '../features/tonight/BayPicture'
import { bayPower } from './bayPower'

/** text = what the wide panel shows; label = the full words (tooltip and screen readers); tone = a state colour, when it is one. */
export type NavBadge = { text: string; label: string; tone?: Tone }

export function navStatus(get: (key: string) => string | null): Record<string, NavBadge> {
  const t = summarize(get)
  const h = headline(t)
  const out: Record<string, NavBadge> = {}

  // the bay's own shortfall (bayPower, the same figure Tonight's verdict and the Bay show)
  const b = t.bay && !t.bay.example ? readBay(get) : null
  const short = b ? bayPower(b.items).short : 0

  // Tonight's count is every warning its page shows: the headline's, plus the bay's shortfall when the headline left it out
  const alerts = h.stickers.filter((s) => s.tone === 'danger' || s.tone === 'warn').map((s) => ({ text: s.text, tone: s.tone }))
  if (short > 0 && !h.stickers.some((s) => /kJ short/.test(s.text))) alerts.push({ text: `${short} kJ short a night`, tone: 'warn' })
  if (alerts.length) {
    out.tonight = { text: String(alerts.length), label: alerts.map((s) => s.text).join(', '), tone: alerts.some((s) => s.tone === 'danger') ? 'danger' : 'warn' }
  }
  if (t.inventory?.count) {
    const n = t.inventory.count.toLocaleString()
    out.inventory = { text: n, label: `${n} ${t.inventory.count === 1 ? 'item' : 'items'}` }
  }
  if (t.buy?.length) out.chemicals = { text: String(t.buy.length), label: `${t.buy.length} to buy`, tone: 'warn' }
  if (t.bay && !t.bay.example) {
    // the figure takes the bay's state: orange when machines get less than they draw, the same colour Tonight and the Bay use
    out.bay = short > 0
      ? { text: `${t.bay.kj} kJ`, label: `${t.bay.kj} kJ a night, machines ${short} kJ short`, tone: 'warn' }
      : { text: `${t.bay.kj} kJ`, label: `${t.bay.kj} kJ a night`, tone: t.bay.kj > 0 ? 'ok' : undefined }
  }

  let spares = 0
  try {
    const list: unknown = JSON.parse(get('modules:spares') ?? 'null')
    if (Array.isArray(list)) spares = list.reduce((n: number, p) => n + (typeof p?.count === 'number' ? p.count : 1), 0)
  } catch {
    // unreadable: no figure
  }
  if (spares > 0) out.modules = { text: String(spares), label: `${spares} spare ${spares === 1 ? 'module' : 'modules'}` }

  const p = t.power
  const bat = t.battery
  if (p?.severity === 'tonight') out.energy = { text: 'Runs dry', label: p.text, tone: 'danger' }
  else if (p?.severity === 'soon') out.energy = { text: 'Soon', label: p.text, tone: 'warn' }
  // a green "OK" beside a short bay reads as a contradiction: say when the first battery runs dry instead, as a plain figure
  else if (p && short > 0 && bat?.nights != null && h.stickers.some((s) => s.text === 'Power OK'))
    out.energy = { text: `${bat.nights} nights`, label: `${bat.name} runs dry in ${bat.nights} nights` }
  else if (p && h.stickers.some((s) => s.text === 'Power OK')) out.energy = { text: 'OK', label: p.text, tone: 'ok' }
  return out
}
