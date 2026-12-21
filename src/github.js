// Zugriff auf das private Daten-Repo über die GitHub-Schnittstelle.
// Der Zugangsschlüssel bleibt ausschließlich in diesem Browser gespeichert.

export const DATEN_REPO = 'andreaskimmig13/Podcast-Digest-Daten';
const WORKFLOW = 'folgen-aktualisieren.yml';
const API = 'https://api.github.com';
const SCHLUESSEL_SPEICHER = 'podcast-digest-schluessel';

export function gespeicherterSchluessel() {
  try {
    return localStorage.getItem(SCHLUESSEL_SPEICHER) || '';
  } catch {
    return '';
  }
}

export function schluesselSpeichern(wert) {
  try {
    if (wert) localStorage.setItem(SCHLUESSEL_SPEICHER, wert);
    else localStorage.removeItem(SCHLUESSEL_SPEICHER);
  } catch {
    /* Speicher nicht verfügbar – dann nur für diese Sitzung */
  }
}

export class GithubFehler extends Error {
  constructor(status, nachricht) {
    super(nachricht);
    this.status = status;
  }
}

async function anfrage(schluessel, pfad, optionen = {}) {
  const res = await fetch(`${API}${pfad}`, {
    cache: 'no-store',
    ...optionen,
    headers: {
      Authorization: `Bearer ${schluessel}`,
      'X-GitHub-Api-Version': '2022-11-28',
      Accept: 'application/vnd.github+json',
      ...(optionen.headers || {}),
    },
  });
  if (res.status === 401) throw new GithubFehler(401, 'Der Zugangsschlüssel ist ungültig oder abgelaufen.');
  if (res.status === 403)
    throw new GithubFehler(403, 'Dem Zugangsschlüssel fehlt eine Berechtigung (Contents: Lesen, Actions: Lesen und Schreiben).');
  if (res.status === 404) throw new GithubFehler(404, 'Nicht gefunden.');
  if (!res.ok) throw new GithubFehler(res.status, `GitHub antwortet mit Fehler ${res.status}.`);
  return res;
}

/** Prüft, ob der Schlüssel Zugriff auf das Daten-Repo hat. */
export async function schluesselPruefen(schluessel) {
  try {
    await anfrage(schluessel, `/repos/${DATEN_REPO}`);
  } catch (e) {
    if (e.status === 404)
      throw new GithubFehler(404, 'Kein Zugriff auf das Repo „Podcast-Digest-Daten“. Ist es beim Schlüssel freigegeben?');
    throw e;
  }
}

/** Lädt folgen.json. Gibt null zurück, wenn es noch keinen Abruf gab. */
export async function folgenLaden(schluessel) {
  try {
    const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/contents/folgen.json?ref=main`, {
      headers: { Accept: 'application/vnd.github.raw+json' },
    });
    return await res.json();
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Letzter Lauf der Action „Folgen aktualisieren“. */
export async function letzterLauf(schluessel) {
  const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/actions/workflows/${WORKFLOW}/runs?per_page=1`);
  const daten = await res.json();
  return daten.workflow_runs?.[0] || null;
}

/** Startet die Action und wartet, bis sie fertig ist (max. ca. 4 Minuten). */
export async function aktualisierenUndWarten(schluessel, beiStatus = () => {}) {
  const start = Date.now();
  await anfrage(schluessel, `/repos/${DATEN_REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main' }),
  });
  beiStatus('gestartet');

  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  while (Date.now() - start < 4 * 60 * 1000) {
    await warte(5000);
    const lauf = await letzterLauf(schluessel);
    // Nur Läufe berücksichtigen, die nach dem Klick gestartet wurden (kleine Toleranz für Uhrzeit-Abweichungen)
    if (!lauf || new Date(lauf.created_at).getTime() < start - 30_000) continue;
    beiStatus(lauf.status);
    if (lauf.status === 'completed') return lauf;
  }
  throw new Error('Der Abruf dauert ungewöhnlich lange. Bitte später neu laden.');
}
