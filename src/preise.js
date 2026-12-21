// Grobe Kostenschätzung pro Folge. Stand der Preise: Dezember 2026.
// Alle Werte hier anpassen, wenn sich Preise oder der Wechselkurs ändern.

export const PREISE = {
  usdZuEur: 0.9, // grober Wechselkurs
  transkriptionUsdProMinute: 0.003, // OpenAI gpt-4o-mini-transcribe, ca. 0,3 Cent/Minute
  claudeEingabeUsdProMioTokens: 2, // Claude Sonnet 5
  claudeAusgabeUsdProMioTokens: 10, // Claude Sonnet 5
  tokensProAudioMinute: 250, // gesprochenes Deutsch, grob geschätzt
  ausgabeTokensProZusammenfassung: 1500,
  vorlesenUsdProMinute: 0.015, // für später (Sprachnachricht)
};

export function hatTranskriptImFeed(folge) {
  return Array.isArray(folge.transkripte) && folge.transkripte.length > 0;
}

export function kostenFuerFolge(folge) {
  const minuten = (folge.dauerSek || 0) / 60;
  const p = PREISE;
  const imFeed = hatTranskriptImFeed(folge);
  const transkriptionUsd = imFeed ? 0 : minuten * p.transkriptionUsdProMinute;
  const zusammenfassungUsd =
    (minuten * p.tokensProAudioMinute * p.claudeEingabeUsdProMioTokens) / 1e6 +
    (p.ausgabeTokensProZusammenfassung * p.claudeAusgabeUsdProMioTokens) / 1e6;
  const transkription = transkriptionUsd * p.usdZuEur;
  const zusammenfassung = zusammenfassungUsd * p.usdZuEur;
  return { imFeed, transkription, zusammenfassung, summe: transkription + zusammenfassung };
}

export function euro(betrag) {
  if (betrag < 1) {
    const cent = Math.max(1, Math.round(betrag * 100));
    return `${cent} ct`;
  }
  return betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
