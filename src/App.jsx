import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  aktualisierenUndWarten,
  folgenLaden,
  gespeicherterSchluessel,
  letzterLauf,
  schluesselPruefen,
  schluesselSpeichern,
} from './github.js';
import { euro, kostenFuerFolge } from './preise.js';

const AUSWAHL_SPEICHER = 'podcast-digest-auswahl';

function ladeAuswahl() {
  try {
    return new Set(JSON.parse(localStorage.getItem(AUSWAHL_SPEICHER) || '[]'));
  } catch {
    return new Set();
  }
}

function speichereAuswahl(set) {
  try {
    localStorage.setItem(AUSWAHL_SPEICHER, JSON.stringify([...set]));
  } catch {
    /* egal */
  }
}

function folgenSchluessel(podcastId, folgeId) {
  return `${podcastId}::${folgeId}`;
}

function datumKurz(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const heute = new Date();
  const gestern = new Date();
  gestern.setDate(heute.getDate() - 1);
  if (d.toDateString() === heute.toDateString()) return 'heute';
  if (d.toDateString() === gestern.toDateString()) return 'gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

function vorWieLange(iso) {
  if (!iso) return 'unbekannt';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return `vor ${Math.round(std / 24)} Tagen`;
}

function dauerText(folge) {
  if (!folge.dauerSek) return 'Länge unbekannt';
  const min = Math.round(folge.dauerSek / 60);
  return `${folge.dauerGeschaetzt ? 'ca. ' : ''}${min} Min.`;
}

// ---------------------------------------------------------------------------

function Anmeldung({ beiAnmeldung }) {
  const [wert, setWert] = useState('');
  const [fehler, setFehler] = useState('');
  const [pruefe, setPruefe] = useState(false);

  async function absenden(e) {
    e.preventDefault();
    setFehler('');
    setPruefe(true);
    try {
      await schluesselPruefen(wert.trim());
      schluesselSpeichern(wert.trim());
      beiAnmeldung(wert.trim());
    } catch (err) {
      setFehler(err.message);
    } finally {
      setPruefe(false);
    }
  }

  return (
    <div className="anmeldung">
      <div className="logo">🎧</div>
      <h1>Podcast-Digest</h1>
      <p className="leise">
        Bitte einmalig deinen GitHub-Zugangsschlüssel eingeben. Er wird nur in diesem Browser gespeichert.
      </p>
      <form onSubmit={absenden}>
        <input
          type="password"
          autoComplete="off"
          placeholder="github_pat_…"
          value={wert}
          onChange={(e) => setWert(e.target.value)}
        />
        <button className="knopf haupt" disabled={!wert.trim() || pruefe}>
          {pruefe ? 'Prüfe …' : 'Anmelden'}
        </button>
      </form>
      {fehler && <p className="fehler">{fehler}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------

function FolgenKarte({ podcast, folge, ausgewaehlt, umschalten }) {
  const k = kostenFuerFolge(folge);
  return (
    <li className={`karte ${ausgewaehlt ? 'gewaehlt' : ''}`} onClick={umschalten}>
      <input type="checkbox" checked={ausgewaehlt} onChange={umschalten} onClick={(e) => e.stopPropagation()} />
      <div className="karte-inhalt">
        <div className="karte-kopf">
          {podcast.bild && <img src={podcast.bild} alt="" loading="lazy" />}
          <span className="podcast-name">{podcast.name}</span>
          <span className="leise">· {datumKurz(folge.datum)} · {dauerText(folge)}</span>
        </div>
        <div className="titel">{folge.titel}</div>
        {folge.beschreibung && <div className="beschreibung">{folge.beschreibung}</div>}
        <div className="kosten">
          {k.imFeed ? (
            <span className="abzeichen gruen">Transkript im Feed</span>
          ) : (
            <span className="abzeichen">Transkription {euro(k.transkription)}</span>
          )}
          <span className="abzeichen">Zusammenfassung {euro(k.zusammenfassung)}</span>
          <span className="summe">≈ {euro(k.summe)}</span>
        </div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------

export default function App() {
  const [schluessel, setSchluessel] = useState(gespeicherterSchluessel());
  const [daten, setDaten] = useState(undefined); // undefined = lädt, null = noch kein Abruf
  const [lauf, setLauf] = useState(null);
  const [fehler, setFehler] = useState('');
  const [filter, setFilter] = useState('alle');
  const [auswahl, setAuswahl] = useState(ladeAuswahl);
  const [abruf, setAbruf] = useState(''); // Status-Text während „Aktualisieren“

  const abmelden = useCallback(() => {
    schluesselSpeichern('');
    setSchluessel('');
    setDaten(undefined);
  }, []);

  const laden = useCallback(async () => {
    if (!schluessel) return;
    setFehler('');
    try {
      const [d, l] = await Promise.all([folgenLaden(schluessel), letzterLauf(schluessel).catch(() => null)]);
      setDaten(d);
      setLauf(l);
    } catch (e) {
      if (e.status === 401) abmelden();
      setFehler(e.message);
      setDaten((alt) => (alt === undefined ? null : alt));
    }
  }, [schluessel, abmelden]);

  useEffect(() => {
    laden();
  }, [laden]);

  async function aktualisieren() {
    setFehler('');
    setAbruf('Abruf wird gestartet …');
    try {
      const l = await aktualisierenUndWarten(schluessel, (status) => {
        if (status === 'gestartet' || status === 'queued') setAbruf('Wartet auf GitHub … (ca. 1 Min.)');
        if (status === 'in_progress') setAbruf('Feeds werden abgerufen …');
      });
      setLauf(l);
      if (l.conclusion !== 'success')
        setFehler('Beim Abruf ist mindestens ein Feed fehlgeschlagen – Details siehe Hinweise unten.');
      await laden();
    } catch (e) {
      setFehler(e.message);
    } finally {
      setAbruf('');
    }
  }

  function umschalten(schl) {
    setAuswahl((alt) => {
      const neu = new Set(alt);
      if (neu.has(schl)) neu.delete(schl);
      else neu.add(schl);
      speichereAuswahl(neu);
      return neu;
    });
  }

  function auswahlLeeren() {
    const leer = new Set();
    speichereAuswahl(leer);
    setAuswahl(leer);
  }

  const podcasts = daten?.podcasts || [];

  const alleFolgen = useMemo(
    () =>
      podcasts
        .flatMap((p) => p.folgen.map((f) => ({ podcast: p, folge: f, schl: folgenSchluessel(p.id, f.id) })))
        .sort((a, b) => (b.folge.datum || '').localeCompare(a.folge.datum || '')),
    [podcasts],
  );

  const sichtbar = filter === 'alle' ? alleFolgen : alleFolgen.filter((x) => x.podcast.id === filter);
  const gewaehlt = alleFolgen.filter((x) => auswahl.has(x.schl));
  const summe = gewaehlt.reduce((s, x) => s + kostenFuerFolge(x.folge).summe, 0);
  const fehlerhafte = podcasts.filter((p) => p.status === 'fehler');

  if (!schluessel) return <Anmeldung beiAnmeldung={setSchluessel} />;

  return (
    <div className={`seite ${gewaehlt.length ? 'mit-leiste' : ''}`}>
      <header>
        <div>
          <h1>🎧 Podcast-Digest</h1>
          <div className="leise">
            {lauf ? `Zuletzt geprüft ${vorWieLange(lauf.updated_at)}` : 'Noch nicht geprüft'}
          </div>
        </div>
        <button className="knopf" onClick={aktualisieren} disabled={!!abruf}>
          {abruf ? '⏳' : '↻'} Aktualisieren
        </button>
      </header>

      {abruf && <div className="hinweis blau">{abruf}</div>}
      {fehler && <div className="hinweis rot">{fehler}</div>}
      {fehlerhafte.map((p) => (
        <div key={p.id} className="hinweis gelb">
          ⚠ <b>{p.name}</b>: Feed konnte nicht abgerufen werden ({p.fehler}).
          {p.folgen.length > 0 && ` Angezeigt wird der letzte bekannte Stand.`}
        </div>
      ))}

      {daten === undefined && <p className="leise mitte">Lade …</p>}

      {daten === null && !fehler && (
        <div className="leer">
          <p>Noch keine Folgen vorhanden.</p>
          <button className="knopf haupt" onClick={aktualisieren} disabled={!!abruf}>
            Ersten Abruf starten
          </button>
        </div>
      )}

      {podcasts.length > 0 && (
        <>
          <nav className="filter">
            <button className={filter === 'alle' ? 'aktiv' : ''} onClick={() => setFilter('alle')}>
              Alle
            </button>
            {podcasts.map((p) => (
              <button key={p.id} className={filter === p.id ? 'aktiv' : ''} onClick={() => setFilter(p.id)}>
                {p.name}
              </button>
            ))}
          </nav>

          <ul className="liste">
            {sichtbar.map(({ podcast, folge, schl }) => (
              <FolgenKarte
                key={schl}
                podcast={podcast}
                folge={folge}
                ausgewaehlt={auswahl.has(schl)}
                umschalten={() => umschalten(schl)}
              />
            ))}
          </ul>
        </>
      )}

      <footer>
        <p className="leise">
          Kosten sind grobe Schätzungen (Preisstand Dez. 2026, Wechselkurs grob). Abgerechnet wird später direkt bei
          OpenAI bzw. Anthropic.
        </p>
        <button className="link" onClick={abmelden}>
          Abmelden (Schlüssel aus diesem Browser löschen)
        </button>
      </footer>

      {gewaehlt.length > 0 && (
        <div className="leiste">
          <div>
            <b>
              {gewaehlt.length} {gewaehlt.length === 1 ? 'Folge' : 'Folgen'}
            </b>{' '}
            · ≈ {euro(summe)}
            <button className="link" onClick={auswahlLeeren}>
              leeren
            </button>
          </div>
          <button className="knopf haupt" disabled title="Kommt in Etappe 2">
            Zusammenfassen · bald
          </button>
        </div>
      )}
    </div>
  );
}
