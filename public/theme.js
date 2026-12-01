// Theme before first paint, so the page never flashes the wrong palette.
// A file, not an inline script, so the Content-Security-Policy can forbid inline scripts.
try {
  const t = localStorage.getItem('ps.theme');
  document.documentElement.dataset.theme =
    t === 'dark' || t === 'light' ? t : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
} catch {}
