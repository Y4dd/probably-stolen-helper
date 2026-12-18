import { useCallback, useSyncExternalStore } from 'react'

/** True while the media query matches. Pages use this one hook instead of their own copies. */
export function useMedia(query: string) {
  const subscribe = useCallback((cb: () => void) => {
    const m = window.matchMedia(query)
    m.addEventListener('change', cb)
    window.addEventListener('resize', cb) // emulated viewports don't always fire the media query's change
    return () => { m.removeEventListener('change', cb); window.removeEventListener('resize', cb) }
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

// True from 960px, where the shared .split puts its columns side by side; pages that change markup there read this.
export const useWide = () => useMedia('(min-width: 960px)')
/** True at phone width (640px and below), where the bottom tab bar and .action-bar appear. */
export const usePhone = () => useMedia('(max-width: 640px)')
