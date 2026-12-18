// The app's one icon set: 20px grid, 1.75 stroke, round joins. Decorative by default; label the button or link that holds it.
const PATHS = {
  tonight: 'M16.5 11.6A7 7 0 1 1 8.4 3.5a5.6 5.6 0 0 0 8.1 8.1z',
  inventory: 'M3 6.5 10 3l7 3.5v7L10 17l-7-3.5zM3 6.5 10 10l7-3.5M10 10v7',
  chemicals: 'M8 3h4M8.5 3v5l-4 6.9A1.4 1.4 0 0 0 5.7 17h8.6a1.4 1.4 0 0 0 1.2-2.1L11.5 8V3M6.6 12.5h6.8',
  bay: 'M4.5 3h11A1.5 1.5 0 0 1 17 4.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-11A1.5 1.5 0 0 1 4.5 3zM10 3v14M3 10h14',
  modules: 'M7 5.5h6A1.5 1.5 0 0 1 14.5 7v6a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 13V7A1.5 1.5 0 0 1 7 5.5zM8 3v2.5M12 3v2.5M8 14.5V17M12 14.5V17M3 8h2.5M3 12h2.5M14.5 8H17M14.5 12H17',
  // a casing with a bolt: the store generator
  generator: 'M5 6h10a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6zM7 6V4M13 6V4M10.8 8.2 8.6 11.3h2.8l-2.2 3.1',
  energy: 'M11 2.5 4.5 11.5H10l-1 6 6.5-9H10z',
  reference: 'M4 15.5v-11A1.5 1.5 0 0 1 5.5 3H16v11H5.5A1.5 1.5 0 0 0 4 15.5zm0 0A1.5 1.5 0 0 0 5.5 17H16v-3M7.5 6.5h5',
  search: 'M9 4a5 5 0 1 1 0 10A5 5 0 0 1 9 4zM12.7 12.7 17 17',
  save: 'M4 3h9.5L17 6.5V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6.5 3v4h6V3M6 17v-5h8v5',
  arrow: 'M4 10h11M10.5 5.5 15 10l-4.5 4.5',
  chevron: 'M5.5 8 10 12.5 14.5 8',
  plus: 'M10 4.5v11M4.5 10h11',
  minus: 'M4.5 10h11',
  close: 'M5.5 5.5l9 9M14.5 5.5l-9 9',
  check: 'M4.5 10.5 8.5 14.5l7-8.5',
  up: 'M10 15.5v-11M5.5 9 10 4.5 14.5 9',
  down: 'M10 4.5v11M5.5 11 10 15.5 14.5 11',
  // dots are tiny stroked circles, so they keep the set's 1.75 stroke
  grip: 'M8.5 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM13.5 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM8.5 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM13.5 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM8.5 15a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM13.5 15a1 1 0 1 1-2 0 1 1 0 0 1 2 0z',
  more: 'M5.5 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM11 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM16.5 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0z',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className ? `icon ${className}` : "icon"} viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}
