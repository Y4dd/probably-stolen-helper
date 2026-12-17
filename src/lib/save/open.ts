export const OPEN_EVENT = 'psh:load-save'
/** Opens the header's save panel from anywhere (e.g. Tonight's call to action). */
export const openSaveLoader = () => window.dispatchEvent(new Event(OPEN_EVENT))
