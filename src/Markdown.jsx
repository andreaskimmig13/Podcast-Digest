// Einfache, sichere Darstellung der Zusammenfassungen (Überschriften, Stichpunkte, Fettdruck).
// Bewusst ohne HTML-Einbettung: Text wird nie als HTML interpretiert.

function inline(text, schluessel) {
  const teile = text.split(/(\*\*[^*]+\*\*)/g);
  return teile.map((t, i) =>
    t.startsWith('**') && t.endsWith('**') ? <strong key={`${schluessel}-${i}`}>{t.slice(2, -2)}</strong> : t,
  );
}

export default function Markdown({ text }) {
  const bloecke = [];
  let liste = null;
  (text || '').split('\n').forEach((zeile, i) => {
    const z = zeile.trim();
    const punkt = z.match(/^[-*•]\s+(.*)$/);
    if (punkt) {
      if (!liste) {
        liste = [];
        bloecke.push({ art: 'liste', eintraege: liste, i });
      }
      liste.push(punkt[1]);
      return;
    }
    liste = null;
    if (!z) return;
    if (z.startsWith('### ')) bloecke.push({ art: 'h4', text: z.slice(4), i });
    else if (z.startsWith('## ')) bloecke.push({ art: 'h3', text: z.slice(3), i });
    else if (z.startsWith('# ')) bloecke.push({ art: 'h3', text: z.slice(2), i });
    else bloecke.push({ art: 'p', text: z, i });
  });

  return (
    <div className="markdown">
      {bloecke.map((b) => {
        if (b.art === 'liste')
          return (
            <ul key={b.i}>
              {b.eintraege.map((e, j) => (
                <li key={j}>{inline(e, `${b.i}-${j}`)}</li>
              ))}
            </ul>
          );
        if (b.art === 'h3') return <h3 key={b.i}>{inline(b.text, b.i)}</h3>;
        if (b.art === 'h4') return <h4 key={b.i}>{inline(b.text, b.i)}</h4>;
        return <p key={b.i}>{inline(b.text, b.i)}</p>;
      })}
    </div>
  );
}
