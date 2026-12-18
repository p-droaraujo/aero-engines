// A page opened while a new version goes live can ask for a file that is not there yet (or no longer is).
// The browser may keep that 404, since /assets is cached for a year. Fetch the files again past the cache and
// reload, at most once a minute, so a real outage never loops.
(function () {
  var KEY = 'ps.recover', busy = false;
  function recover() {
    if (busy) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch (e) { return; }
    busy = true;
    var seen = {};
    performance.getEntriesByType('resource').forEach(function (r) { if (r.name.indexOf(location.origin + '/assets/') === 0) seen[r.name] = 1; });
    document.querySelectorAll('script[src*="/assets/"], link[href*="/assets/"]').forEach(function (e) { seen[e.src || e.href] = 1; });
    var again = Object.keys(seen).map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}); });
    Promise.all(again).then(function () { location.reload(); });
  }
  // a lazy part of the app failed to load
  addEventListener('vite:preloadError', recover);
  // a script or stylesheet of the page itself failed
  addEventListener('error', function (e) {
    var u = e.target && (e.target.src || e.target.href);
    if (u && String(u).indexOf(location.origin + '/assets/') === 0) recover();
  }, true);
})();
