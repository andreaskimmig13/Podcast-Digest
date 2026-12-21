// Grobe Kostenschätzung pro Folge. Stand der Preise: Dezember 2026.
// Gleiche Werte wie im Daten-Repo (scripts/gemeinsam.mjs). Hier anpassen, wenn sich Preise ändern.

export const PREISE = {
  usdZuEur: 0.9, // grober Wechselkurs
  transkriptionUsdProMinute: 0.003, // OpenAI gpt-4o-mini-transcribe, ca. 0,3 Cent/Minute
  claudeEingabeUsdProMioTokens: 2, // Claude Sonnet
  claudeAusgabeUsdProMioTokens: 10, // Claude Sonnet
  tokensProAudioMinute: 330, // gesprochenes Deutsch, grob geschätzt (Erfahrungswert)
  ausgabeTokensProZusammenfassung: 1200,
  vorlesenUsdProMinute: 0.015, // OpenAI gpt-4o-mini-tts, ca. 1,5 Cent/Minute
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
  // zwei Durchgänge: Entwurf + Faktencheck (Transkript wird zweimal gelesen, Entwurf einmal zusätzlich)
  const eingabeTokens = 2 * minuten * p.tokensProAudioMinute + p.ausgabeTokensProZusammenfassung;
  const ausgabeTokens = 2 * p.ausgabeTokensProZusammenfassung;
  const zusammenfassungUsd =
    (eingabeTokens * p.claudeEingabeUsdProMioTokens + ausgabeTokens * p.claudeAusgabeUsdProMioTokens) / 1e6;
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

/** Kosten einer Sprachnachricht (Sprechtext + Vertonung). Länge ca. 4 Min. bei 1 Folge, bis ca. 8 Min. bei mehreren. */
export function sprachKosten(anzahl) {
  const p = PREISE;
  const minuten = Math.min(4 + 1.5 * (anzahl - 1), 8);
  const sprechtextUsd = (anzahl * 900 * p.claudeEingabeUsdProMioTokens + 1600 * p.claudeAusgabeUsdProMioTokens) / 1e6;
  return (minuten * p.vorlesenUsdProMinute + sprechtextUsd) * p.usdZuEur;
}

export function euro(betrag) {
  if (!betrag) return '0 ct';
  if (betrag < 1) {
    const cent = Math.max(1, Math.round(betrag * 100));
    return `${cent} ct`;
  }
  return betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
