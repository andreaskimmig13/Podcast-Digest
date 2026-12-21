// Brücke vom Folgenfinder: Adresse …/?podcast=<Name>&folge=<Titel>
// Die Folge wird im eigenen Bestand gesucht und zum Zusammenfassen vorausgewählt.

import { speicherLesen, speicherSchreiben } from './hilfen.js';

const SPEICHER = 'podcast-digest-bruecke';

const norm = (x) =>
  String(x || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '');

/** Liest den Wunsch aus der Adresse (und merkt ihn sich, falls erst angemeldet werden muss). */
export function wunschLesen() {
  try {
    const p = new URLSearchParams(window.location.search);
    const podcast = (p.get('podcast') || '').trim().slice(0, 200);
    const folge = (p.get('folge') || '').trim().slice(0, 300);
    if (podcast && folge) {
      const w = { podcast, folge };
      speicherSchreiben(SPEICHER, w);
      // Parameter aus der Adresse entfernen, damit Neuladen ihn nicht erneut auslöst
      window.history.replaceState(null, '', window.location.pathname);
      return w;
    }
  } catch {
    /* egal */
  }
  return speicherLesen(SPEICHER, null);
}

export function wunschErledigt() {
  speicherSchreiben(SPEICHER, null);
}

/** Passt der Podcast aus dem Folgenfinder zu einem eigenen Podcast? */
export function podcastPasst(name, p) {
  const a = norm(name);
  const kandidaten = [p.name, p.suche].map(norm).filter(Boolean);
  return kandidaten.some((b) => a === b || (b.length >= 5 && a.includes(b)) || (a.length >= 5 && b.includes(a)));
}

/** Sucht die Folge per Titel (Spotify- und Feed-Titel sind meist gleich, manchmal leicht gekürzt). */
export function folgeFinden(titel, folgen) {
  const t = norm(titel);
  if (!t) return null;
  return (
    folgen.find((f) => norm(f.titel) === t) ||
    folgen.find((f) => {
      const g = norm(f.titel);
      return g.length >= 12 && t.length >= 12 && (g.includes(t) || t.includes(g));
    }) ||
    null
  );
}

/** Eintrag für podcasts.json aus einem Apple-Treffer (gleiches Format wie im Reiter „Podcasts“). */
export function podcastEintrag(t, vorhanden, zuId) {
  let id = zuId(t.collectionName);
  while (vorhanden.some((p) => p.id === id)) id = `${id}-2`;
  return {
    id,
    name: t.collectionName,
    feedUrl: t.feedUrl,
    appleId: t.collectionId,
    suche: t.collectionName,
    autorEnthaelt: t.artistName,
  };
}
