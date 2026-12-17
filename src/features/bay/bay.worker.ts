import { anneal, type AnnealOptions } from './solver'

// Runs the annealer off the main thread. Stop = the page terminates this worker.
self.onmessage = (e: MessageEvent<Omit<AnnealOptions, 'onProgress'>>) => {
  const res = anneal({
    ...e.data,
    progressEvery: 20_000,
    onProgress: (it, kj, layout) => postMessage({ type: 'progress', it, kj, layout }),
  })
  postMessage({ type: 'done', it: e.data.iterations, ...res })
}
