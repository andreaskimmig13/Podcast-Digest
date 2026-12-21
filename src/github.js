// Zugriff auf das private Daten-Repo über die GitHub-Schnittstelle.
// Der Zugangsschlüssel bleibt ausschließlich in diesem Browser gespeichert.

export const DATEN_REPO = 'andreaskimmig13/Podcast-Digest-Daten';
export const WF_FOLGEN = 'folgen-aktualisieren.yml';
export const WF_ZUSAMMENFASSEN = 'zusammenfassen.yml';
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
    throw new GithubFehler(
      403,
      'Dem Zugangsschlüssel fehlt eine Berechtigung (nötig: Contents „Read and write“, Actions „Read and write“).',
    );
  if (res.status === 404) throw new GithubFehler(404, 'Nicht gefunden.');
  if (res.status === 409) throw new GithubFehler(409, 'Die Datei wurde zwischenzeitlich geändert. Bitte neu laden.');
  if (res.status === 422) throw new GithubFehler(422, 'GitHub hat die Anfrage abgelehnt (422).');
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

/** Liest eine JSON-Datei aus dem Daten-Repo. Gibt null zurück, wenn es sie (noch) nicht gibt. */
export async function jsonLesen(schluessel, pfad) {
  try {
    const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/contents/${pfad}?ref=main`, {
      headers: { Accept: 'application/vnd.github.raw+json' },
    });
    return await res.json();
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export const folgenLaden = (s) => jsonLesen(s, 'folgen.json');

function base64ZuText(b64) {
  const bytes = Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function textZuBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

/** Liest eine JSON-Datei inkl. Versionskennung (sha), um sie danach ändern zu können. */
export async function jsonMitVersion(schluessel, pfad) {
  const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/contents/${pfad}?ref=main`);
  const d = await res.json();
  return { inhalt: JSON.parse(base64ZuText(d.content)), sha: d.sha };
}

export async function jsonSchreiben(schluessel, pfad, inhalt, sha, nachricht) {
  await anfrage(schluessel, `/repos/${DATEN_REPO}/contents/${pfad}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: nachricht,
      content: textZuBase64(JSON.stringify(inhalt, null, 2) + '\n'),
      sha,
      branch: 'main',
    }),
  });
}

/** Letzte Läufe einer Action. */
export async function laeufe(schluessel, workflow, anzahl = 1) {
  const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/actions/workflows/${workflow}/runs?per_page=${anzahl}`);
  const daten = await res.json();
  return daten.workflow_runs || [];
}

export async function letzterLauf(schluessel) {
  return (await laeufe(schluessel, WF_FOLGEN, 1))[0] || null;
}

export async function workflowStarten(schluessel, workflow, inputs = {}) {
  await anfrage(schluessel, `/repos/${DATEN_REPO}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs }),
  });
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));

/** Startet „Folgen aktualisieren“ und wartet, bis die Action fertig ist (max. ca. 4 Minuten). */
export async function aktualisierenUndWarten(schluessel, beiStatus = () => {}) {
  const start = Date.now();
  await workflowStarten(schluessel, WF_FOLGEN);
  beiStatus('gestartet');
  while (Date.now() - start < 4 * 60 * 1000) {
    await warte(5000);
    const lauf = await letzterLauf(schluessel);
    // Nur Läufe berücksichtigen, die nach dem Klick gestartet wurden (Toleranz für Uhrzeit-Abweichungen)
    if (!lauf || new Date(lauf.created_at).getTime() < start - 30_000) continue;
    beiStatus(lauf.status);
    if (lauf.status === 'completed') return lauf;
  }
  throw new Error('Der Abruf dauert ungewöhnlich lange. Bitte später neu laden.');
}

/** Sucht den Lauf „Zusammenfassen <auftragId>“, der nach „seit“ (ms) gestartet wurde. */
export async function zusammenfassenLauf(schluessel, auftragId, seit = 0) {
  const liste = await laeufe(schluessel, WF_ZUSAMMENFASSEN, 15);
  return (
    liste.find(
      (l) =>
        (l.display_title || '').endsWith(auftragId) && new Date(l.created_at).getTime() >= seit - 30_000,
    ) || null
  );
}

/** Lädt eine Datei (z. B. Audio) aus dem Daten-Repo als Blob. */
export async function dateiLaden(schluessel, pfad, typ) {
  const res = await anfrage(schluessel, `/repos/${DATEN_REPO}/contents/${pfad}?ref=main`, {
    headers: { Accept: 'application/vnd.github.raw+json' },
  });
  const daten = await res.arrayBuffer();
  return new Blob([daten], { type: typ });
}

/** Podcast-Suche bei Apple (JSONP, funktioniert ohne Server). */
export function appleSuche(begriff) {
  return new Promise((resolve, reject) => {
    const name = `pdSuche${Date.now()}`;
    const skript = document.createElement('script');
    const aufraeumen = () => {
      delete window[name];
      skript.remove();
      clearTimeout(zeit);
    };
    const zeit = setTimeout(() => {
      aufraeumen();
      reject(new Error('Die Suche hat zu lange gedauert.'));
    }, 10_000);
    window[name] = (d) => {
      aufraeumen();
      resolve((d.results || []).filter((r) => r.feedUrl));
    };
    skript.onerror = () => {
      aufraeumen();
      reject(new Error('Die Suche ist fehlgeschlagen.'));
    };
    skript.src = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=DE&limit=12&term=${encodeURIComponent(
      begriff,
    )}&callback=${name}`;
    document.body.appendChild(skript);
  });
}
