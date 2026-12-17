import type { Item } from '../../features/inventory/inventory'
import type { Bay } from '../../features/bay/model'

export { SAVE_FOLDER } from './apply'

type Props = {
  onImportInventory?: (items: Item[], mode: 'add' | 'replace') => void
  onImportBay?: (bay: Bay) => void
}

// Save import moved to the header's "Load my save" (SaveLoader.tsx). Kept as a no-op so tabs that still
// mount it compile; delete this file once no tab imports it.
export function SaveImport(_props: Props) {
  return null
}
