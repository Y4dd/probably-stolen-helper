// One colour per bay part, wherever it is drawn (the Bay, Tonight's bay picture, Energy rows).
// Parts read from a save keep the save's own ids ("powerblock"), so they are matched to the catalog by name first.
// Display only: the hues and their order stay in src/features/bay/parts.ts.
import { CATALOG, type BayItem } from '../features/bay/model'
import { partColor } from '../features/bay/parts'

export const colorOfPart = (it: Pick<BayItem, 'catalogId' | 'name'>) =>
  partColor(CATALOG.find((c) => c.name === it.name)?.catalogId ?? it.catalogId)
