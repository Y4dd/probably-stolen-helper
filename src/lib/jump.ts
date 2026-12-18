/** Scroll an element into view (smoothly, unless the player asked for reduced motion), then focus it or `focus` without a second jump. */
export function jumpTo(el: Element | null, focus?: HTMLElement | null) {
  if (!el) return
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  const target = focus ?? (el instanceof HTMLElement ? el : null)
  target?.focus({ preventScroll: true })
}
