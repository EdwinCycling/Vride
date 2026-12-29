// Distance is cumulative, so riders keep their order across a lap boundary.
export function orderPacerHudEntries(entries) {
  return entries.filter(entry => Number.isFinite(entry.distance)).slice().sort((a, b) =>
    b.distance - a.distance || Number(!!b.you) - Number(!!a.you) || String(a.id).localeCompare(String(b.id))
  ).map((entry, index) => ({...entry, position: index + 1}));
}

export function renderPacerHudRows(host, entries, {translate = value => value} = {}) {
  const ordered = orderPacerHudEntries(entries);
  const player = ordered.find(entry => entry.you);
  const rows = new Map([...host.children].map(row => [row.dataset.racerId, row]));
  const ids = new Set(ordered.map(entry => String(entry.id)));
  for (const [id, row] of rows) if (!ids.has(id)) { row.remove(); rows.delete(id); }
  for (const [index, entry] of ordered.entries()) {
    const id = String(entry.id);
    let row = rows.get(id);
    if (!row) {
      row = document.createElement('div');
      row.className = 'pacer-row' + (entry.you ? ' you' : '');
      row.dataset.racerId = id; row.setAttribute('role', 'listitem');
      row.innerHTML = '<span class="pacer-rank"></span><span class="pacer-row-name"><i class="pacer-dot"></i><span data-role="name"></span></span><span class="pacer-gap"></span><strong class="pacer-watts"></strong>';
      rows.set(id, row);
    }
    if (host.children[index] !== row) host.insertBefore(row, host.children[index] ?? null);
    row.querySelector('.pacer-rank').textContent = String(entry.position);
    row.querySelector('[data-role="name"]').textContent = entry.name;
    const dot = row.querySelector('.pacer-dot');
    dot.style.backgroundColor = entry.color;
    const gap = entry.distance - (player?.distance ?? entry.distance);
    const gapNode = row.querySelector('.pacer-gap');
    const metres = Math.round(Math.abs(gap));
    gapNode.textContent = entry.you ? '0 m' : metres === 0 ? '0 m' : `${gap > 0 ? '+' : '−'}${metres} m`;
    gapNode.classList.toggle('behind', gap < -0.5);
    gapNode.title = entry.you ? entry.name : metres === 0 ? translate('LEVEL') :
      translate(gap > 0 ? '{gap} m ahead' : '{gap} m behind', {gap: `${gap > 0 ? '+' : '−'}${metres}`});
    row.querySelector('.pacer-watts').textContent = `${Math.round(entry.power)} W`;
    row.title = `${entry.name} · ${Number(entry.wkg || 0).toFixed(1)} W/kg · ${gapNode.title}`;
    row.setAttribute('aria-label', `${entry.position}. ${row.title} · ${Math.round(entry.power)} W`);
  }
}
