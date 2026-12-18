/** Keeps a figure together on one line: "1-4 kJ" → "1‑4 kJ" (non-breaking hyphen, then a no-break space before the unit). */
export const noBreak = (s: string) =>
  s.replace(/(\d)\s*[-–]\s*(?=\d)/g, '$1\u2011').replace(/(\d) (?=[A-Za-z°%])/g, '$1\u00a0')
