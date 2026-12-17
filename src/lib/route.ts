/** Tab id from a location hash like "#reference?q=dream%20cap" (the part before "?"), or '' when unreadable. */
export function tabFromHash(hash: string): string {
  try {
    return decodeURIComponent(hash.replace(/^#/, '').split('?')[0])
  } catch {
    return '' // malformed % escape
  }
}
