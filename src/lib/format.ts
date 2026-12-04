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

/**
 * Read a typed number. The UI locale's decimal mark is the decimal; the other mark groups thousands,
 * unless it appears once and is not followed by exactly three digits (12.5 typed in Portuguese).
 */
export function readNumber(text: string, decimal: string): number | null {
  const s = text.trim().replace(/\s/g, '');
  if (!s) return null;
  const other = decimal === ',' ? '.' : ',';
  const parts = s.split(other);
  let clean: string;
  if (s.includes(decimal)) clean = parts.join('').replace(decimal, '.');
  else if (parts.length === 2 && !/^\d{3}$/.test(parts[1]!)) clean = parts.join('.');
  else clean = parts.join('');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

