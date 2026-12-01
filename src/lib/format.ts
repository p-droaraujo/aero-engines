/** Number formatting through the browser's Intl (decimal mark and grouping follow the UI locale). */
let locale = 'en-US';
const cache = new Map<string, Intl.NumberFormat>();

export function setLocale(l: string): void {
  locale = l;
  cache.clear();
}

export function fmt(v: number, digits = 0): string {
  const key = `${locale}:${digits}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    cache.set(key, f);
  }
  return f.format(v);
}

/** Non-breaking space between a number and its unit. */
export const NB = ' ';
