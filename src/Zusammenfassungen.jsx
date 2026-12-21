import { useEffect, useState } from 'react';
import { dateiLaden, jsonLesen } from './github.js';
import Markdown from './Markdown.jsx';
import { euro, kostenFuerFolge, sprachKosten } from './preise.js';
import { datumKurz, datumUhrzeit, dauerText } from './hilfen.js';

const STATUS = {
  fertig: { text: 'fertig', klasse: 'gruen' },
  teilweise: { text: 'teilweise', klasse: 'gelb' },
  fehler: { text: 'Fehler', klasse: 'rot' },
  laeuft: { text: 'läuft', klasse: 'blau' },
};

/** Der Faktencheck wurde abgebrochen oder ist fehlgeschlagen (Vermerk kommt aus dem Daten-Repo). */
const ungeprueft = (e) => /ungeprüfter Entwurf/i.test(e.pruefvermerk || '');

function FolgenBlock({ e, offen: startOffen = true }) {
  const [offen, setOffen] = useState(startOffen);
  return (
    <section className="ergebnis">
      <button className="ergebnis-kopf" onClick={() => setOffen(!offen)}>
        <div>
          <div className="leise">
            {e.podcastName} · {datumKurz(e.datum)} · {dauerText(e)}
          </div>
          <div className="titel">{e.titel}</div>
        </div>
        <span className="pfeil">{offen ? '▾' : '▸'}</span>
      </button>
      {offen && (
        <>
          <Markdown text={e.zusammenfassung} />
          {e.pruefvermerk && (
            <details className={`pruefung${ungeprueft(e) ? ' ungeprueft' : ''}`}>
              <summary>
                {ungeprueft(e)
                  ? '⚠ Nicht geprüft'
                  : /keine korrekturen/i.test(e.pruefvermerk)
                    ? '✓ Faktencheck: keine Korrekturen nötig'
                    : '✓ Faktencheck: Korrekturen vorgenommen'}
              </summary>
              <Markdown text={e.pruefvermerk} />
            </details>
          )}
          <div className="leise klein">
            Transkript: {e.transkriptQuelle} · Kosten bei Erstellung ≈{' '}
            {euro((e.kosten?.transkription || 0) + (e.kosten?.zusammenfassung || 0))}
            {e.link && (
              <>
                {' '}
                ·{' '}
                <a href={e.link} target="_blank" rel="noreferrer">
                  zur Folge
                </a>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}


function Sprachnachricht({ schluessel, auftrag }) {
  const [url, setUrl] = useState('');
  const [datei, setDatei] = useState(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState('');
  const minuten = Math.max(1, Math.round((auftrag.audio.dauerSek || 0) / 60));
  const dateiname = `Podcast-Digest ${auftrag.titel}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 60) + '.mp3';

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  async function laden() {
    setLaedt(true);
    setFehler('');
    try {
      const blob = await dateiLaden(schluessel, auftrag.audio.datei, 'audio/mpeg');
      setDatei(new File([blob], dateiname, { type: 'audio/mpeg' }));
      setUrl(URL.createObjectURL(blob));
    } catch (e) {
      setFehler(e.message);
    } finally {
      setLaedt(false);
    }
  }

  async function teilen() {
    try {
      await navigator.share({ files: [datei], title: auftrag.titel });
    } catch {
      /* abgebrochen */
    }
  }

  const teilenMoeglich = datei && navigator.canShare?.({ files: [datei] });

  return (
    <section className="ergebnis sprache">
      <div className="sprache-kopf">🎙 Sprachnachricht · ca. {minuten} Min.</div>
      {!url && (
        <button className="knopf haupt breit" onClick={laden} disabled={laedt}>
          {laedt ? 'Lade …' : '▶ Anhören'}
        </button>
      )}
      {url && (
        <>
          <audio controls autoPlay src={url} className="player" />
          <div className="sprache-knoepfe">
            {teilenMoeglich && (
              <button className="knopf" onClick={teilen}>
                Teilen (WhatsApp, Telegram …)
              </button>
            )}
            <a className="knopf" href={url} download={dateiname}>
              Herunterladen
            </a>
          </div>
        </>
      )}
      {fehler && <div className="hinweis rot">{fehler}</div>}
    </section>
  );
}

export function Detail({ schluessel, index, offen, zurueck, sprachnachrichtErstellen, neuZusammenfassen, laufend }) {
  const [auftrag, setAuftrag] = useState(null);
  const [folgen, setFolgen] = useState(null);
  const [fehler, setFehler] = useState('');

  useEffect(() => {
    let abbruch = false;
    (async () => {
      try {
        let a = null;
        let hashes = [];
        if (offen.art === 'auftrag') {
          a = await jsonLesen(schluessel, `ergebnisse/auftraege/${offen.id}.json`);
          hashes = (a?.folgen || []).map((s) => index?.zusammengefasst?.[s]).filter(Boolean);
        } else {
          hashes = [offen.hash];
        }
        const f = await Promise.all(hashes.map((h) => jsonLesen(schluessel, `ergebnisse/folgen/${h}.json`)));
        if (!abbruch) {
          setAuftrag(a);
          setFolgen(f.filter(Boolean));
        }
      } catch (e) {
        if (!abbruch) setFehler(e.message);
      }
    })();
    return () => {
      abbruch = true;
    };
  }, [schluessel, index, offen]);

  return (
    <div className="detail">
      <button className="link zurueck" onClick={zurueck}>
        ← zurück
      </button>
      {fehler && <div className="hinweis rot">{fehler}</div>}
      {!folgen && !fehler && <p className="leise mitte">Lade …</p>}
      {auftrag && (
        <div className="leise klein">
          {datumUhrzeit(auftrag.erstelltUm)} · {auftrag.modus === 'gebuendelt' ? 'gebündelt' : 'einzeln'} · Kosten ≈{' '}
          {euro(auftrag.kosten?.gesamt)}
        </div>
      )}
      {folgen?.some((f) => f.unvollstaendig || (f.vorlage || 1) < 2) && (
        <div className="hinweis gelb">
          {folgen.some((f) => f.unvollstaendig)
            ? 'Diese Zusammenfassung ist unvollständig (abgeschnitten).'
            : 'Diese Zusammenfassung hat noch das alte Format (ohne Faktencheck).'}
          <button
            className="knopf breit abstand"
            disabled={!!laufend}
            onClick={() =>
              neuZusammenfassen(
                auftrag,
                folgen.map((f) => f.schluessel),
                folgen.reduce((s, f) => s + kostenFuerFolge({ dauerSek: f.dauerSek, transkripte: [{}] }).zusammenfassung, 0),
              )
            }
          >
            {laufend ? 'Läuft gerade …' : '🔄 Neu zusammenfassen (ohne neue Transkription)'}
          </button>
        </div>
      )}
      {folgen && folgen.length > 0 && (auftrag?.audio ? (
        <Sprachnachricht schluessel={schluessel} auftrag={auftrag} />
      ) : (
        <button
          className="knopf breit abstand"
          disabled={!!laufend}
          onClick={() => sprachnachrichtErstellen(auftrag, folgen.map((f) => f.schluessel))}
        >
          {laufend ? 'Läuft gerade …' : `🎙 Sprachnachricht erstellen (ca. ${euro(sprachKosten(folgen.length))})`}
        </button>
      ))}
      {auftrag?.fehler?.length > 0 && (
        <div className="hinweis gelb">
          {auftrag.fehler.map((f, i) => (
            <div key={i}>
              ⚠ {f.titel || f.schluessel}: {f.fehler}
            </div>
          ))}
        </div>
      )}
      {auftrag?.ueberblick && (
        <section className="ergebnis ueberblick">
          <h2>Überblick</h2>
          <Markdown text={auftrag.ueberblick} />
        </section>
      )}
      {folgen?.map((e) => (
        <FolgenBlock key={e.schluessel} e={e} offen={!auftrag?.ueberblick} />
      ))}
    </div>
  );
}

export default function Zusammenfassungen({ index, oeffnen, neu }) {
  const auftraege = index?.auftraege || [];
  if (auftraege.length === 0)
    return (
      <div className="leer">
        <p>Noch keine Zusammenfassungen.</p>
        <p className="leise">Im Reiter „Folgen“ Folgen antippen und unten auf „Zusammenfassen“ tippen.</p>
      </div>
    );
  return (
    <ul className="liste">
      {auftraege.map((a) => {
        const s = STATUS[a.status] || STATUS.fertig;
        return (
          <li key={a.id} className="karte" onClick={() => oeffnen({ art: 'auftrag', id: a.id })}>
            <div className="karte-inhalt">
              <div className="karte-kopf">
                <span className={`abzeichen ${s.klasse}`}>{s.text}</span>
                {a.folgen?.some((f) => neu?.has(f)) && <span className="abzeichen gelb">Neu</span>}
                <span className="leise">
                  {datumUhrzeit(a.erstelltUm)} · {a.modus === 'gebuendelt' ? 'gebündelt' : 'einzeln'}
                </span>
              </div>
              <div className="titel">
                {a.audio && <span title="mit Sprachnachricht">🎙 </span>}
                {a.titel}
              </div>
              <div className="kosten">
                <span className="summe">≈ {euro(a.kostenGesamt)}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
