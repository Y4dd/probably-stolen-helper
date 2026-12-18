import { anneal, suggest, type AnnealOptions } from './solver'

// Runs the annealer off the main thread. Stop = the page terminates this worker.
// Progress goes out at most every PROGRESS_MS, and only when the best so far has improved, so a fast search
// doesn't flood the page with re-renders.
const PROGRESS_MS = 150
self.onmessage = (e: MessageEvent<Omit<AnnealOptions, 'onProgress'> & { mode?: 'suggest' }>) => {
  if (e.data.mode === 'suggest') return postMessage({ type: 'suggest', ...suggest(e.data.bay, e.data.seed, e.data.iterations, e.data.goal) })
  let last = performance.now(), sent = -Infinity
  const res = anneal({
    ...e.data,
    progressEvery: 20_000,
    onProgress: (it, value, best) => {
      const now = performance.now()
      if (now - last < PROGRESS_MS) return
      last = now
      if (value > sent) { sent = value; postMessage({ type: 'progress', it, ...best() }) }
      else postMessage({ type: 'tick', it })
    },
  })
  postMessage({ type: 'done', it: e.data.iterations, ...res })
}
