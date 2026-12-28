// Temporary pause for detail enrichment. Basic ride summaries remain available.
export const DETAIL_DATA_PAUSED = true;

export function detailWorkNotice(doc = document, locale = 'en') {
  const lang = String(locale).toLowerCase();
  const notice = doc.createElement('aside');
  notice.className = 'vride-detail-work-notice';
  notice.setAttribute('role', 'note');
  const title = doc.createElement('strong');
  title.textContent = 'Work in progress';
  const text = doc.createElement('span');
  text.textContent = lang.startsWith('nl')
    ? 'Nieuwe detailgegevens worden tijdelijk niet opgehaald. Opgeslagen gegevens blijven zichtbaar.'
    : lang.startsWith('de')
      ? 'Neue Detaildaten werden vorübergehend nicht abgerufen. Gespeicherte Daten bleiben sichtbar.'
      : 'New detail data is temporarily paused. Saved data remains visible.';
  notice.append(title, text);
  if (!doc.querySelector('link[data-vride-detail-pause]')) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./detail-data-pause.css', import.meta.url).href;
    link.dataset.vrideDetailPause = '';
    doc.head.append(link);
  }
  return notice;
}
