import { useEffect, useState } from 'react'

/** Fired on window after any tool writes a value, so the shell's tool list can refresh its figures. */
export const STORED_EVENT = 'psh:stored'

// Shared persistence for every tool. Keys are namespaced by feature, e.g. 'inventory:items'.
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial // corrupt or unavailable storage: start fresh rather than crash
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // quota exceeded or private mode: keep working in memory
    }
    window.dispatchEvent(new Event(STORED_EVENT))
  }, [key, value])
  return [value, setValue] as const
}
