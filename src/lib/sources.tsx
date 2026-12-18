// One name per source site, so Reference, Chemicals and Energy name a guide the same way ("Bloxodes wiki").
// The full address rides in the link's title. Names follow the titles in the sourced data files.
const SITE_NAMES: Record<string, string> = {
  'allthings.how': 'All Things How',
  'bloxodes.com': 'Bloxodes wiki',
  'gamewith.ai': 'GameWith',
  'gamingdeputy.com': 'Gaming Deputy',
  'keengamer.com': 'KeenGamer',
  'probablystolen.org': 'probablystolen.org',
  'prodigygamers.com': 'Prodigy Gamers',
  'tposegaming.com': 'TPOS Gaming',
  'treyexgaming.com': 'Treyex Gaming',
  'whisperofthehouse.com': 'Whisper of the House',
  'wikily.gg': 'Wikily',
}

const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export const siteName = (url: string) => SITE_NAMES[host(url)] ?? host(url)

// "allthings.how/probably-stolen-dream-dust/" -> "dream dust", to tell two pages of one site apart
const topic = (url: string) => {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
    return last.replace(/^probably-stolen-/, '').replace(/-/g, ' ')
  } catch { return '' }
}

export const SourceLink = ({ url }: { url: string }) => <a href={url} title={url} target="_blank" rel="noreferrer">{siteName(url)}</a>

/** Named source links, one per site. A site with several pages links each by topic: "All Things How (dream dust, chemistry)". */
export function SourceLinks({ urls }: { urls: string[] }) {
  const bySite = new Map<string, string[]>()
  for (const u of urls) bySite.set(siteName(u), [...(bySite.get(siteName(u)) ?? []), u])
  const link = (u: string, text: string) => <a key={u} href={u} target="_blank" rel="noreferrer" title={u}>{text}</a>
  return (
    <span className="source-links">
      {[...bySite].map(([name, pages]) => pages.length === 1 ? link(pages[0], name) : (
        <span key={name}>{name} ({pages.map((u, i) => <span key={u}>{i > 0 && ', '}{link(u, topic(u) || `page ${i + 1}`)}</span>)})</span>
      ))}
    </span>
  )
}
