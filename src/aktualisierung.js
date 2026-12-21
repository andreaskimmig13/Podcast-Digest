// Prüft, ob eine neuere Version der App veröffentlicht wurde, und lädt sie dann automatisch.
// Hintergrund: GitHub Pages lässt Browser die Startseite bis zu 10 Minuten zwischenspeichern,
// sodass nach einem Update sonst noch die alte Version angezeigt wird.

const SPERRE = 'podcast-digest-neu-geladen';

function aktuellesSkript() {
  const s = [...document.scripts].find((x) => /assets\/index-[^/]+\.js/.test(x.src));
  return s ? s.src.match(/assets\/index-[^/]+\.js/)[0] : null;
}

export async function aufNeueVersionPruefen() {
  try {
    const aktuell = aktuellesSkript();
    if (!aktuell) return; // z. B. lokale Entwicklung
    const html = await fetch(`./index.html?pruefung=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text());
    const live = (html.match(/assets\/index-[^"']+\.js/) || [])[0];
    if (!live || live === aktuell) {
      sessionStorage.removeItem(SPERRE);
      return;
    }
    // Schutz vor Endlosschleife: höchstens einmal pro Minute neu laden
    const zuletzt = Number(sessionStorage.getItem(SPERRE) || 0);
    if (Date.now() - zuletzt < 60_000) return;
    sessionStorage.setItem(SPERRE, String(Date.now()));
    location.replace(`${location.pathname}?v=${Date.now()}${location.hash}`);
  } catch {
    /* offline o. ä. – dann eben beim nächsten Mal */
  }
}

export function versionspruefungStarten() {
  aufNeueVersionPruefen();
  // auch prüfen, wenn die App aus dem Hintergrund zurückkommt
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') aufNeueVersionPruefen();
  });
}
