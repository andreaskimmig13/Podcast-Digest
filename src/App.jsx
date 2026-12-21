import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  WF_ZUSAMMENFASSEN,
  aktualisierenUndWarten,
  folgenLaden,
  gespeicherterSchluessel,
  jsonLesen,
  letzterLauf,
  schluesselPruefen,
  schluesselSpeichern,
  workflowStarten,
  zusammenfassenLauf,
} from './github.js';
import { buendelKosten, euro, kostenFuerFolge, sprachKosten } from './preise.js';
import {
  datumKurz,
  dauerText,
  folgenSchluessel,
  speicherLesen,
  speicherSchreiben,
  vorWieLange,
} from './hilfen.js';
import Zusammenfassungen, { Detail } from './Zusammenfassungen.jsx';
import Podcasts from './Podcasts.jsx';

const AUSWAHL_SPEICHER = 'podcast-digest-auswahl';
const LAUFEND_SPEICHER = 'podcast-digest-laufend';
const NEU_SPEICHER = 'podcast-digest-neu'; // fertig, aber noch nicht geöffnet

// Kurzbeschreibung eines Auftrags, z. B. „Titel“ + 2 weitere
function auftragText(eintrag) {
  if (!eintrag) return '';
  const n = eintrag.anzahl || 1;
  if (!eintrag.titel) return `${n} ${n === 1 ? 'Folge' : 'Folgen'}`;
  return `„${eintrag.titel}“${n > 1 ? ` + ${n - 1} weitere` : ''}`;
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

function FolgenKarte({ podcast, folge, ausgewaehlt, umschalten, hash, lesen, laeuft, istNeu }) {
  const k = kostenFuerFolge(folge, !!hash);
  return (
    <li className={`karte ${ausgewaehlt ? 'gewaehlt' : ''}`} onClick={umschalten}>
      <input type="checkbox" checked={ausgewaehlt} onChange={umschalten} onClick={(e) => e.stopPropagation()} />
      <div className="karte-inhalt">
        <div className="karte-kopf">
          {podcast.bild && <img src={podcast.bild} alt="" loading="lazy" />}
          <span className="podcast-name">{podcast.name}</span>
          <span className="leise">
            · {datumKurz(folge.datum)} · {dauerText(folge)}
          </span>
        </div>
        <div className="titel">{folge.titel}</div>
        {folge.beschreibung && <div className="beschreibung">{folge.beschreibung}</div>}
        <div className="kosten">
          {laeuft ? (
            <span className="abzeichen blau">
              {laeuft === 'in_progress' ? '⏳ wird zusammengefasst …' : '⏳ startet gleich …'}
            </span>
          ) : hash ? (
            <>
              {istNeu && <span className="abzeichen gelb">Neu</span>}
              <button
              className="abzeichen gruen knopf-abzeichen"
              onClick={(e) => {
                e.stopPropagation();
                lesen(hash);
              }}
            >
              ✓ Zusammenfassung lesen
              </button>
            </>
          ) : (
            <>
              {k.imFeed ? (
                <span className="abzeichen gruen">Transkript im Feed</span>
              ) : (
                <span className="abzeichen">Transkription {euro(k.transkription)}</span>
              )}
              <span className="abzeichen">Zusammenfassung {euro(k.zusammenfassung)}</span>
            </>
          )}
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
  const [index, setIndex] = useState(null);
  const [lauf, setLauf] = useState(null);
  const [fehler, setFehler] = useState('');
  const [meldung, setMeldung] = useState(null); // { text, klasse }
  const [reiter, setReiter] = useState('folgen');
  const [offen, setOffen] = useState(null); // Detailansicht einer Zusammenfassung
  const [filter, setFilter] = useState('alle');
  const [auswahl, setAuswahl] = useState(() => new Set(speicherLesen(AUSWAHL_SPEICHER, [])));
  const [modus, setModus] = useState('einzeln');
  const [format, setFormat] = useState(() => speicherLesen('podcast-digest-format', 'text'));
  const [abruf, setAbruf] = useState(''); // Status-Text während „Aktualisieren“
  const [laufend, setLaufend] = useState(() => speicherLesen(LAUFEND_SPEICHER, null)); // laufender Auftrag
  const [laufStatus, setLaufStatus] = useState('');
  const [neu, setNeu] = useState(() => new Set(speicherLesen(NEU_SPEICHER, [])));
  const beobachtet = useRef(null);

  // „Neu“-Markierungen hinzufügen bzw. entfernen (im Browser gemerkt)
  const neuAendern = useCallback((hinzu = [], weg = []) => {
    setNeu((alt) => {
      const n = new Set(alt);
      hinzu.forEach((s) => n.add(s));
      weg.forEach((s) => n.delete(s));
      speicherSchreiben(NEU_SPEICHER, [...n]);
      return n;
    });
  }, []);

  // Erfolgsmeldung nach 10 Sekunden automatisch ausblenden
  useEffect(() => {
    if (meldung?.klasse !== 'gruen') return;
    const t = setTimeout(() => setMeldung(null), 10_000);
    return () => clearTimeout(t);
  }, [meldung]);

  const abmelden = useCallback(() => {
    schluesselSpeichern('');
    setSchluessel('');
    setDaten(undefined);
  }, []);

  const laden = useCallback(async () => {
    if (!schluessel) return;
    setFehler('');
    try {
      const [d, i, l] = await Promise.all([
        folgenLaden(schluessel),
        jsonLesen(schluessel, 'ergebnisse/index.json'),
        letzterLauf(schluessel).catch(() => null),
      ]);
      setDaten(d);
      setIndex(i);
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

  // Laufenden Zusammenfassen-Auftrag beobachten (auch nach Neuladen der Seite)
  useEffect(() => {
    if (!schluessel || !laufend || beobachtet.current === laufend.id) return;
    beobachtet.current = laufend.id;
    let abbruch = false;
    (async () => {
      const start = laufend.gestartet;
      while (!abbruch && Date.now() - start < 100 * 60 * 1000) {
        try {
          const l = await zusammenfassenLauf(schluessel, laufend.id, laufend.gestartet);
          if (l) {
            setLaufStatus(l.status);
            if (l.status === 'completed') {
              await new Promise((r) => setTimeout(r, 3000)); // kurz warten, bis die Ergebnisse gespeichert sind
              await laden();
              if (l.conclusion === 'success') {
                neuAendern(laufend.folgen || []);
                setMeldung({ text: `✓ Fertig: ${auftragText(laufend)}`, klasse: 'gruen' });
              } else {
                setMeldung({
                  text: `Zusammenfassung von ${auftragText(laufend)} mit Fehlern beendet – Details im Reiter „Zusammenfassungen“.`,
                  klasse: 'rot',
                });
              }
              setReiter('zusammenfassungen');
              setOffen({ art: 'auftrag', id: laufend.id });
              break;
            }
          }
        } catch {
          /* kurz Netzprobleme – weiter versuchen */
        }
        await new Promise((r) => setTimeout(r, 10_000));
      }
      if (!abbruch) {
        speicherSchreiben(LAUFEND_SPEICHER, null);
        setLaufend(null);
        setLaufStatus('');
        beobachtet.current = null;
      }
    })();
    return () => {
      abbruch = true;
      beobachtet.current = null;
    };
  }, [schluessel, laufend, laden, neuAendern]);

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
        setFehler('Beim Abruf ist mindestens ein Feed fehlgeschlagen – Details siehe Hinweise.');
      await laden();
    } catch (e) {
      setFehler(e.message);
    } finally {
      setAbruf('');
    }
  }

  function auswahlSetzen(neu) {
    speicherSchreiben(AUSWAHL_SPEICHER, [...neu]);
    setAuswahl(neu);
  }

  function umschalten(schl) {
    const neu = new Set(auswahl);
    if (neu.has(schl)) neu.delete(schl);
    else neu.add(schl);
    auswahlSetzen(neu);
  }

  const podcasts = daten?.podcasts || [];
  const zusammengefasst = index?.zusammengefasst || {};

  const alleFolgen = useMemo(
    () =>
      podcasts
        .flatMap((p) => p.folgen.map((f) => ({ podcast: p, folge: f, schl: folgenSchluessel(p.id, f.id) })))
        .sort((a, b) => (b.folge.datum || '').localeCompare(a.folge.datum || '')),
    [podcasts],
  );

  const sichtbar = filter === 'alle' ? alleFolgen : alleFolgen.filter((x) => x.podcast.id === filter);
  const gewaehlt = alleFolgen.filter((x) => auswahl.has(x.schl));
  const effektiverModus = gewaehlt.length >= 2 ? modus : 'einzeln';
  const summe =
    gewaehlt.reduce((s, x) => s + kostenFuerFolge(x.folge, !!zusammengefasst[x.schl]).summe, 0) +
    (effektiverModus === 'gebuendelt' ? buendelKosten(gewaehlt.length) : 0) +
    (format === 'sprache' ? sprachKosten(gewaehlt.length) : 0);
  const fehlerhafte = podcasts.filter((p) => p.status === 'fehler');

  // Startet die Action „Zusammenfassen“ und merkt sich den Auftrag zum Beobachten.
  async function auftragStarten({ id, modus: m, folgen, format: f, anzahl, neu = false }) {
    setFehler('');
    setMeldung(null);
    try {
      await workflowStarten(schluessel, WF_ZUSAMMENFASSEN, {
        auftrag_id: id,
        modus: m,
        folgen: JSON.stringify(folgen),
        format: f,
        neu_zusammenfassen: neu ? 'true' : 'false',
      });
      const erste = alleFolgen.find((x) => x.schl === folgen[0]);
      const eintrag = { id, gestartet: Date.now(), anzahl, format: f, folgen, titel: erste?.folge.titel || '' };
      speicherSchreiben(LAUFEND_SPEICHER, eintrag);
      setLaufend(eintrag);
      setLaufStatus('queued');
      return true;
    } catch (e) {
      setFehler(e.message);
      return false;
    }
  }

  async function zusammenfassen() {
    const n = gewaehlt.length;
    const frage =
      `${n} ${n === 1 ? 'Folge' : 'Folgen'} ${effektiverModus === 'gebuendelt' ? 'gebündelt ' : ''}zusammenfassen` +
      `${format === 'sprache' ? ' – mit Sprachnachricht' : ''}?\n` +
      `Geschätzte Kosten: ca. ${euro(summe)}\n\nDauer: ca. 1–5 Minuten pro Folge.`;
    if (!window.confirm(frage)) return;
    const ok = await auftragStarten({
      id: `a-${Date.now().toString(36)}`,
      modus: effektiverModus,
      folgen: gewaehlt.map((x) => x.schl),
      format,
      anzahl: n,
    });
    if (ok) auswahlSetzen(new Set());
  }

  // Vorhandene Zusammenfassung neu erstellen (gespeichertes Transkript wird wiederverwendet)
  async function neuZusammenfassen(auftrag, folgenListe, kosten) {
    if (!window.confirm(`Neu zusammenfassen – mit Faktencheck, ohne neue Transkription?\nGeschätzte Kosten: ca. ${euro(kosten)}\nDauer: ca. 1–2 Minuten.`)) return;
    await auftragStarten(
      auftrag
        ? { id: auftrag.id, modus: auftrag.modus, folgen: auftrag.folgen, format: 'text', anzahl: auftrag.folgen.length, neu: true }
        : { id: `a-${Date.now().toString(36)}`, modus: 'einzeln', folgen: folgenListe, format: 'text', anzahl: folgenListe.length, neu: true },
    );
  }

  // Sprachnachricht für eine bestehende Zusammenfassung erstellen
  async function sprachnachrichtErstellen(auftrag, folgenListe) {
    const kosten = sprachKosten(folgenListe.length);
    if (!window.confirm(`Sprachnachricht erstellen?\nGeschätzte Kosten: ca. ${euro(kosten)}\nDauer: ca. 1–2 Minuten.`)) return;
    await auftragStarten(
      auftrag
        ? { id: auftrag.id, modus: auftrag.modus, folgen: auftrag.folgen, format: 'sprache', anzahl: auftrag.folgen.length }
        : { id: `a-${Date.now().toString(36)}`, modus: 'einzeln', folgen: folgenListe, format: 'sprache', anzahl: folgenListe.length },
    );
  }

  if (!schluessel) return <Anmeldung beiAnmeldung={setSchluessel} />;

  const laufText =
    laufStatus === 'in_progress'
      ? `${laufend?.format === 'sprache' ? 'Zusammenfassung mit Sprachnachricht' : 'Zusammenfassung'} läuft: ${auftragText(laufend)} … du kannst die App schließen.`
      : `Zusammenfassung wird gestartet: ${auftragText(laufend)} (wartet auf GitHub)`;

  const zeigeLeiste = reiter === 'folgen' && gewaehlt.length > 0;

  return (
    <div className={`seite ${zeigeLeiste ? 'mit-leiste' : ''}`}>
      <header>
        <div>
          <h1>🎧 Podcast-Digest</h1>
          <div className="leise">{lauf ? `Folgen geprüft ${vorWieLange(lauf.updated_at)}` : 'Noch nicht geprüft'}</div>
        </div>
        <button className="knopf" onClick={aktualisieren} disabled={!!abruf}>
          {abruf ? '⏳' : '↻'} Aktualisieren
        </button>
      </header>

      <nav className="reiter">
        {[
          ['folgen', 'Folgen'],
          ['zusammenfassungen', 'Zusammenfassungen'],
          ['podcasts', 'Podcasts'],
        ].map(([id, text]) => (
          <button
            key={id}
            className={reiter === id ? 'aktiv' : ''}
            onClick={() => {
              setReiter(id);
              setOffen(null);
            }}
          >
            {text}
          </button>
        ))}
      </nav>

      {laufend && <div className="hinweis blau">⏳ {laufText}</div>}
      {meldung && (
        <div className={`hinweis ${meldung.klasse}`} onClick={() => setMeldung(null)}>
          {meldung.text}
        </div>
      )}
      {abruf && <div className="hinweis blau">{abruf}</div>}
      {fehler && <div className="hinweis rot">{fehler}</div>}

      {reiter === 'folgen' && (
        <>
          {fehlerhafte.map((p) => (
            <div key={p.id} className="hinweis gelb">
              ⚠ <b>{p.name}</b>: Feed konnte nicht abgerufen werden ({p.fehler}).
              {p.folgen.length > 0 && ' Angezeigt wird der letzte bekannte Stand.'}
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
                    hash={zusammengefasst[schl]}
                    laeuft={laufend?.folgen?.includes(schl) ? laufStatus || 'queued' : ''}
                    istNeu={neu.has(schl)}
                    lesen={(hash) => {
                      neuAendern([], [schl]);
                      setReiter('zusammenfassungen');
                      setOffen({ art: 'folge', hash });
                    }}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {reiter === 'zusammenfassungen' &&
        (offen ? (
          <Detail
            schluessel={schluessel}
            index={index}
            offen={offen}
            zurueck={() => setOffen(null)}
            sprachnachrichtErstellen={sprachnachrichtErstellen}
            neuZusammenfassen={neuZusammenfassen}
            laufend={laufend}
          />
        ) : (
          <Zusammenfassungen
            index={index}
            neu={neu}
            oeffnen={(o) => {
              const a = index?.auftraege?.find((x) => x.id === o.id);
              neuAendern([], a?.folgen || []);
              setOffen(o);
            }}
          />
        ))}

      {reiter === 'podcasts' && <Podcasts schluessel={schluessel} folgenDaten={daten} nachAenderung={aktualisieren} />}

      <footer>
        <p className="leise">
          Kosten sind grobe Schätzungen (Preisstand Dez. 2026, Wechselkurs grob). Abgerechnet wird direkt bei OpenAI
          bzw. Anthropic.
        </p>
        <button className="link" onClick={abmelden}>
          Abmelden (Schlüssel aus diesem Browser löschen)
        </button>
      </footer>

      {zeigeLeiste && (
        <div className="leiste">
          <div className="leiste-zeile">
            <div>
              <b>
                {gewaehlt.length} {gewaehlt.length === 1 ? 'Folge' : 'Folgen'}
              </b>{' '}
              · ≈ {euro(summe)}
              <button className="link" onClick={() => auswahlSetzen(new Set())}>
                leeren
              </button>
            </div>
          </div>
          <div className="leiste-zeile">
            <div className="umschalter">
              <button
                className={format === 'text' ? 'aktiv' : ''}
                onClick={() => {
                  setFormat('text');
                  speicherSchreiben('podcast-digest-format', 'text');
                }}
              >
                Text
              </button>
              <button
                className={format === 'sprache' ? 'aktiv' : ''}
                onClick={() => {
                  setFormat('sprache');
                  speicherSchreiben('podcast-digest-format', 'sprache');
                }}
              >
                Text + 🎙 Sprache
              </button>
            </div>
            {gewaehlt.length >= 2 && (
              <div className="umschalter">
                <button className={modus === 'einzeln' ? 'aktiv' : ''} onClick={() => setModus('einzeln')}>
                  Einzeln
                </button>
                <button className={modus === 'gebuendelt' ? 'aktiv' : ''} onClick={() => setModus('gebuendelt')}>
                  Gebündelt
                </button>
              </div>
            )}
          </div>
          <button className="knopf haupt breit" onClick={zusammenfassen} disabled={!!laufend}>
            {laufend ? 'Läuft gerade …' : 'Zusammenfassen'}
          </button>
        </div>
      )}
    </div>
  );
}
