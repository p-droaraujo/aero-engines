import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';
import { HOME, readLast, startNavigator } from './navigator';
import { App } from './shell/App';
import { startLanguage } from './shell/lang';
import { startUnits } from './shell/unitSystem';

// Vercel Web Analytics (cookieless). The script is same-origin, /_vercel/insights; only Vercel serves it,
// so a local build or preview skips it.
if (import.meta.env.PROD && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) void import('@vercel/analytics').then((m) => m.inject());

await startLanguage();
startUnits();
startNavigator(readLast, HOME);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
