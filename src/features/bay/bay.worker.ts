import { anneal, suggest, type AnnealOptions } from './solver'

// Runs the annealer off the main thread. Stop = the page terminates this worker.
self.onmessage = (e: MessageEvent<Omit<AnnealOptions, 'onProgress'> & { mode?: 'suggest' }>) => {
  if (e.data.mode === 'suggest') return postMessage({ type: 'suggest', ...suggest(e.data.bay, e.data.seed, e.data.iterations) })
  const res = anneal({
    ...e.data,
    progressEvery: 20_000,
    onProgress: (it, kj, items, value) => postMessage({ type: 'progress', it, kj, items, value }),
  })
  postMessage({ type: 'done', it: e.data.iterations, ...res })
}
