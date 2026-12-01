/** The one thing kept from the old Progress module: reopen where you left (one localStorage key). */
const KEY = 'ps.last';

export function readLast(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writeLast(hash: string): void {
  try {
    localStorage.setItem(KEY, hash);
  } catch {
    /* private mode or storage full: losing the last place is acceptable */
  }
}
