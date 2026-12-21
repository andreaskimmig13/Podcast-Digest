import { useEffect, useState } from 'react';
import { jsonLesen } from './github.js';
import Markdown from './Markdown.jsx';
import { euro } from './preise.js';
import { datumKurz, datumUhrzeit, dauerText } from './hilfen.js';

const STATUS = {
  fertig: { text: 'fertig', klasse: 'gruen' },
  teilweise: { text: 'teilweise', klasse: 'gelb' },
  fehler: { text: 'Fehler', klasse: 'rot' },
  laeuft: { text: 'läuft', klasse: 'blau' },
};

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

export function Detail({ schluessel, index, offen, zurueck }) {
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

export default function Zusammenfassungen({ index, oeffnen }) {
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
                <span className="leise">
                  {datumUhrzeit(a.erstelltUm)} · {a.modus === 'gebuendelt' ? 'gebündelt' : 'einzeln'}
                </span>
              </div>
              <div className="titel">{a.titel}</div>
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
