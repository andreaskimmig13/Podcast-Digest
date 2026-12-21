import { useCallback, useEffect, useState } from 'react';
import { appleSuche, jsonMitVersion, jsonSchreiben } from './github.js';
import { zuId } from './hilfen.js';

export default function Podcasts({ schluessel, folgenDaten, nachAenderung }) {
  const [liste, setListe] = useState(null); // { inhalt, sha }
  const [fehler, setFehler] = useState('');
  const [begriff, setBegriff] = useState('');
  const [treffer, setTreffer] = useState(null);
  const [sucht, setSucht] = useState(false);
  const [speichert, setSpeichert] = useState(false);

  const laden = useCallback(async () => {
    setFehler('');
    try {
      setListe(await jsonMitVersion(schluessel, 'podcasts.json'));
    } catch (e) {
      setFehler(e.message);
    }
  }, [schluessel]);

  useEffect(() => {
    laden();
  }, [laden]);

  async function speichern(neueListe, nachricht) {
    setSpeichert(true);
    setFehler('');
    try {
      // immer frisch laden, damit nichts überschrieben wird
      const aktuell = await jsonMitVersion(schluessel, 'podcasts.json');
      const inhalt = { ...aktuell.inhalt, podcasts: neueListe(aktuell.inhalt.podcasts) };
      await jsonSchreiben(schluessel, 'podcasts.json', inhalt, aktuell.sha, nachricht);
      await laden();
      nachAenderung();
      return true;
    } catch (e) {
      setFehler(
        e.status === 403
          ? 'Speichern nicht erlaubt: Beim Zugangsschlüssel muss „Contents“ auf „Read and write“ stehen.'
          : e.message,
      );
      return false;
    } finally {
      setSpeichert(false);
    }
  }

  async function entfernen(p) {
    if (!window.confirm(`„${p.name}“ entfernen? Bereits erstellte Zusammenfassungen bleiben erhalten.`)) return;
    await speichern((alt) => alt.filter((x) => x.id !== p.id), `Podcast entfernt: ${p.name}`);
  }

  async function suchen(e) {
    e.preventDefault();
    if (!begriff.trim()) return;
    setSucht(true);
    setFehler('');
    try {
      setTreffer(await appleSuche(begriff.trim()));
    } catch (err) {
      setFehler(err.message);
    } finally {
      setSucht(false);
    }
  }

  async function hinzufuegen(t) {
    const vorhanden = liste?.inhalt.podcasts || [];
    if (vorhanden.some((p) => p.appleId === t.collectionId || p.feedUrl === t.feedUrl)) {
      setFehler(`„${t.collectionName}“ ist schon in der Liste.`);
      return;
    }
    let id = zuId(t.collectionName);
    while (vorhanden.some((p) => p.id === id)) id = `${id}-2`;
    const eintrag = {
      id,
      name: t.collectionName,
      feedUrl: t.feedUrl,
      appleId: t.collectionId,
      suche: t.collectionName,
      autorEnthaelt: t.artistName,
    };
    const ok = await speichern((alt) => [...alt, eintrag], `Podcast hinzugefügt: ${t.collectionName}`);
    if (ok) {
      setTreffer(null);
      setBegriff('');
    }
  }

  const bilder = Object.fromEntries((folgenDaten?.podcasts || []).map((p) => [p.id, p]));

  return (
    <div>
      {fehler && <div className="hinweis rot">{fehler}</div>}
      {speichert && <div className="hinweis blau">Speichere … danach werden die Folgen neu abgerufen.</div>}

      <h2 className="abschnitt">Deine Podcasts</h2>
      {!liste && !fehler && <p className="leise">Lade …</p>}
      <ul className="liste">
        {liste?.inhalt.podcasts.map((p) => {
          const daten = bilder[p.id];
          return (
            <li key={p.id} className="karte zeile">
              {daten?.bild ? <img className="cover" src={daten.bild} alt="" /> : <div className="cover" />}
              <div className="karte-inhalt">
                <div className="titel">{p.name}</div>
                <div className="leise klein">
                  {daten ? `${daten.folgen.length} Folgen` : 'noch nicht abgerufen'}
                  {daten?.status === 'fehler' && ' · ⚠ Feed-Fehler'}
                </div>
              </div>
              <button className="knopf klein" onClick={() => entfernen(p)} disabled={speichert}>
                Entfernen
              </button>
            </li>
          );
        })}
      </ul>

      <h2 className="abschnitt">Podcast hinzufügen</h2>
      <form className="suche" onSubmit={suchen}>
        <input
          type="search"
          placeholder="Name des Podcasts …"
          value={begriff}
          onChange={(e) => setBegriff(e.target.value)}
        />
        <button className="knopf haupt" disabled={sucht || !begriff.trim()}>
          {sucht ? '…' : 'Suchen'}
        </button>
      </form>
      {treffer && treffer.length === 0 && <p className="leise">Nichts gefunden.</p>}
      {treffer && treffer.length > 0 && (
        <ul className="liste">
          {treffer.map((t) => (
            <li key={t.collectionId} className="karte zeile">
              <img className="cover" src={t.artworkUrl100} alt="" />
              <div className="karte-inhalt">
                <div className="titel">{t.collectionName}</div>
                <div className="leise klein">{t.artistName}</div>
              </div>
              <button className="knopf klein haupt" onClick={() => hinzufuegen(t)} disabled={speichert}>
                +
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
