// Grobe Kostenschätzung pro Folge. Stand der Preise: Dezember 2026.
// Gleiche Werte wie im Daten-Repo (scripts/gemeinsam.mjs). Hier anpassen, wenn sich Preise ändern.

export const PREISE = {
  usdZuEur: 0.9, // grober Wechselkurs
  transkriptionUsdProMinute: 0.003, // OpenAI gpt-4o-mini-transcribe, ca. 0,3 Cent/Minute
  claudeEingabeUsdProMioTokens: 2, // Claude Sonnet
  claudeAusgabeUsdProMioTokens: 10, // Claude Sonnet
  tokensProAudioMinute: 250, // gesprochenes Deutsch, grob geschätzt
  ausgabeTokensProZusammenfassung: 1500,
  vorlesenUsdProMinute: 0.015, // für später (Sprachnachricht)
};

export function hatTranskriptImFeed(folge) {
  return Array.isArray(folge.transkripte) && folge.transkripte.length > 0;
}

/** Kosten einer Folge. Ist sie schon zusammengefasst, kostet sie nichts mehr. */
export function kostenFuerFolge(folge, schonZusammengefasst = false) {
  const p = PREISE;
  const imFeed = hatTranskriptImFeed(folge);
  if (schonZusammengefasst) return { imFeed, vorhanden: true, transkription: 0, zusammenfassung: 0, summe: 0 };
  const minuten = (folge.dauerSek || 0) / 60;
  const transkriptionUsd = imFeed ? 0 : minuten * p.transkriptionUsdProMinute;
  const zusammenfassungUsd =
    (minuten * p.tokensProAudioMinute * p.claudeEingabeUsdProMioTokens) / 1e6 +
    (p.ausgabeTokensProZusammenfassung * p.claudeAusgabeUsdProMioTokens) / 1e6;
  const transkription = transkriptionUsd * p.usdZuEur;
  const zusammenfassung = zusammenfassungUsd * p.usdZuEur;
  return { imFeed, vorhanden: false, transkription, zusammenfassung, summe: transkription + zusammenfassung };
}

/** Zusatzkosten für den gemeinsamen Überblick bei „gebündelt“. */
export function buendelKosten(anzahl) {
  const p = PREISE;
  const usd = (anzahl * 800 * p.claudeEingabeUsdProMioTokens + 2000 * p.claudeAusgabeUsdProMioTokens) / 1e6;
  return usd * p.usdZuEur;
}

export function euro(betrag) {
  if (!betrag) return '0 ct';
  if (betrag < 1) {
    const cent = Math.max(1, Math.round(betrag * 100));
    return `${cent} ct`;
  }
  return betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
