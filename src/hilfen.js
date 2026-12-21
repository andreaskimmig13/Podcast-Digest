export function datumKurz(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const heute = new Date();
  const gestern = new Date();
  gestern.setDate(heute.getDate() - 1);
  if (d.toDateString() === heute.toDateString()) return 'heute';
  if (d.toDateString() === gestern.toDateString()) return 'gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

export function datumUhrzeit(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function vorWieLange(iso) {
  if (!iso) return 'unbekannt';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return `vor ${Math.round(std / 24)} Tagen`;
}

export function dauerText(folge) {
  if (!folge.dauerSek) return 'Länge unbekannt';
  const min = Math.round(folge.dauerSek / 60);
  return `${folge.dauerGeschaetzt ? 'ca. ' : ''}${min} Min.`;
}

export function folgenSchluessel(podcastId, folgeId) {
  return `${podcastId}::${folgeId}`;
}

export function speicherLesen(name, standard) {
  try {
    const wert = localStorage.getItem(name);
    return wert == null ? standard : JSON.parse(wert);
  } catch {
    return standard;
  }
}

export function speicherSchreiben(name, wert) {
  try {
    if (wert == null) localStorage.removeItem(name);
    else localStorage.setItem(name, JSON.stringify(wert));
  } catch {
    /* egal */
  }
}

export function zuId(text) {
  return (
    text
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'podcast'
  );
}
