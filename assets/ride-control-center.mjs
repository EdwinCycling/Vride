export const PACER_MIN_PERCENT = 50;
export const PACER_MAX_PERCENT = 150;

export function normalizePacerPercent(value) {
  if (value == null || value === '') return 100;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(PACER_MIN_PERCENT, Math.min(PACER_MAX_PERCENT, Math.round(number / 5) * 5)) : 100;
}

export function scaledPacerWatts(watts, percent) {
  return Math.max(0, Number(watts) || 0) * normalizePacerPercent(percent) / 100;
}

// Keep the menu independent of the ride engine. All live values and actions
// come from the same functions used by the cockpit.
export function mountRideControlCenter({ getItems, getLanguage, getPacerPercent,
  setPacerPercent, steer, getJunction, chooseJunction, setMapZoom, refreshMap,
  endRide, isRiding, getClimb, paintClimb }) {
  const words = {
    nl: ['Ritmenu','Fietscomputer','Gekozen metrics','Alle metrics','Routekaart','Bediening','Sluiten','Vorige','Volgende','Alle categorieën','Geen gegevens beschikbaar','Pacers harder','Pacers zachter','Automatische zoom','Links','Rechts','Rit beëindigen','Kaart groter','Kaart kleiner','Kies richting','Rijpositie','Klimdetail','Helling nu','Gemiddeld vooruit','Hoogte','Hoogtemeters'],
    en: ['Ride menu','Bike computer','Selected metrics','All metrics','Route map','Controls','Close','Previous','Next','All categories','No data available','Harder pacers','Easier pacers','Automatic zoom','Left','Right','End ride','Zoom in','Zoom out','Choose direction','Road position','Climb detail','Grade now','Average ahead','Elevation','Ascent'],
    de: ['Fahrtmenü','Fahrradcomputer','Gewählte Werte','Alle Werte','Routenkarte','Bedienung','Schließen','Zurück','Weiter','Alle Kategorien','Keine Daten verfügbar','Pacer stärker','Pacer schwächer','Automatischer Zoom','Links','Rechts','Fahrt beenden','Vergrößern','Verkleinern','Richtung wählen','Fahrposition','Anstiegsdetails','Steigung jetzt','Durchschnitt voraus','Höhe','Höhenmeter']
  };
  const w = i => (words[getLanguage()] || words.en)[i];
  const dialog = document.createElement('dialog');
  dialog.id = 'rideControlCenter';
  dialog.className = 'ride-control-center';
  dialog.innerHTML = `
    <header class="rc-header"><h2 id="rcTitle"></h2><button type="button" class="rc-close"></button></header>
    <nav class="rc-tabs" role="tablist"></nav>
    <section class="rc-panel" role="tabpanel">
      <div class="rc-filter" hidden><select aria-label="Metric category"></select></div>
      <div class="rc-metrics"></div>
      <div class="rc-pages" hidden><button type="button" data-page="-1"></button><span></span><button type="button" data-page="1"></button></div>
      <div class="rc-map" data-ride-menu-map-host hidden><div class="rc-map-tools"><button type="button" data-zoom="-1"></button><button type="button" data-zoom="0"></button><button type="button" data-zoom="1"></button></div></div>
      <div class="rc-climb" hidden><div class="rc-climb-stats"></div><canvas aria-label="Elevation profile around the rider"></canvas><div><div class="rc-climb-axis"><span>−25 m</span><b>0 m</b><span>+100 m</span></div><div class="rc-grade-legend"><span>−15%</span><i></i><span>0%</span><i></i><span>+15%</span></div></div></div>
      <div class="rc-controls" hidden>
        <div class="rc-control-block"><strong class="rc-steer-title"></strong><div class="rc-button-pair"><button type="button" data-steer="left"></button><button type="button" data-steer="right"></button></div><span class="rc-steer-feedback" role="status"></span><div class="rc-junction"></div></div>
        <div class="rc-control-block"><strong>Pacers <output></output></strong><div class="rc-button-pair"><button type="button" data-pacer="-1">−</button><button type="button" data-pacer="1">+</button></div></div>
        <button type="button" class="rc-end"></button>
      </div>
      <p class="rc-empty" hidden></p>
    </section>`;
  dialog.setAttribute('aria-labelledby','rcTitle');
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const tabs = ['computer','selected','all','map','climb','controls'];
  const tabLabels = [1,2,3,4,20,5];
  const nav = find('.rc-tabs'), grid = find('.rc-metrics'), filter = find('.rc-filter'),
    select = filter.querySelector('select'), pages = find('.rc-pages'), mapHost = find('.rc-map'),
    controls = find('.rc-controls'), empty = find('.rc-empty');
  let tab = 'selected', page = 0, category = '', zoom = 0, mapMark = null, mapNode = null, timer = null, lastKeys = '';
  const buttons = tabs.map((name, index) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'rc-tab-' + name; b.setAttribute('role','tab');
    b.setAttribute('aria-controls','rcPanel'); b.dataset.tab = name;
    b.addEventListener('click', () => showTab(name)); nav.append(b); return b;
  });
  find('.rc-panel').id = 'rcPanel';
  function localize() {
    find('#rcTitle').textContent = w(0);
    find('.rc-close').textContent = '× ' + w(6);
    buttons.forEach((b,i) => { b.textContent = w(tabLabels[i]); });
    nav.setAttribute('aria-label',w(0));
    find('[data-page="-1"]').textContent = '← ' + w(7);
    find('[data-page="1"]').textContent = w(8) + ' →';
    find('[data-zoom="-1"]').textContent = '− ' + w(18);
    find('[data-zoom="0"]').textContent = w(13);
    find('[data-zoom="1"]').textContent = '+ ' + w(17);
    find('.rc-steer-title').textContent = w(19);
    find('[data-steer="left"]').textContent = '← ' + w(14);
    find('[data-steer="right"]').textContent = w(15) + ' →';
    find('[data-pacer="-1"]').setAttribute('aria-label',w(12));
    find('[data-pacer="1"]').setAttribute('aria-label',w(11));
    find('.rc-end').textContent = w(16);
    empty.textContent = w(10);
  }
  function restoreMap() {
    if (mapMark) {
      if (mapMark.parentNode && mapNode) mapMark.before(mapNode);
      mapMark.remove(); mapMark = null; mapNode = null;
      refreshMap?.();
    }
  }
  function mountMap() {
    const node = document.getElementById('rideGpxMap');
    if (!node || node.hidden || mapMark) return false;
    mapMark = document.createComment('Route map position');
    node.before(mapMark); mapNode = node;
    mapHost.prepend(node); refreshMap?.(); return true;
  }
  function metricPageSize() {
    const width = Math.max(1, grid.clientWidth || dialog.clientWidth - 36);
    const height = Math.max(90, grid.clientHeight || dialog.clientHeight - 190);
    const cols = Math.max(1, Math.min(4, Math.floor(width / 145)));
    const rows = Math.max(1, Math.min(6, Math.floor(height / 82)));
    return { cols, size:cols * rows };
  }
  function render(force = false) {
    if (!dialog.open) return;
    if (tab === 'climb') {
      const data = getClimb?.();
      const host = find('.rc-climb-stats');
      if (!host.children.length) {
        for (const index of [21,22,23,24]) {
          const card=document.createElement('div'), label=document.createElement('span'), value=document.createElement('b');
          card.className='rc-card'; label.textContent=w(index); card.append(label,value); host.append(card);
        }
      }
      const pct = n => Number.isFinite(n) ? (n>=.05?'+':'')+n.toFixed(1)+'%' : '—';
      const values = [pct(data?.currentGrade),pct(data?.gradeAhead),data?.elevation ?? '—',data?.ascent ?? '—'];
      [...host.querySelectorAll('b')].forEach((el,i)=>{el.textContent=values[i];});
      paintClimb?.(find('.rc-climb canvas'),data?.profile || null);
      return;
    }
    if (tab === 'controls') {
      find('.rc-controls output').textContent = getPacerPercent() + '%';
      const junction = getJunction?.(), host = find('.rc-junction');
      const key = JSON.stringify(junction || null);
      if (host.dataset.key !== key) {
        host.dataset.key = key; host.replaceChildren();
        if (junction?.choices?.length) {
          const label = document.createElement('strong'); label.textContent = w(19) + ' · ' + junction.name; host.append(label);
          for (const choice of junction.choices) {
            const b = document.createElement('button'); b.type = 'button';
            b.textContent = (choice.direction === 'left' ? '← ' : choice.direction === 'right' ? '→ ' : '↑ ') + choice.label;
            b.addEventListener('click', () => { chooseJunction(choice.choiceId??choice.direction,junction.id); close(); });
            host.append(b);
          }
        }
      }
      return;
    }
    if (tab === 'map') return;
    const all = getItems(tab) || [];
    if (tab === 'all') {
      const groups = [...new Set(all.map(item => item.group).filter(Boolean))];
      const signature = JSON.stringify(groups);
      if (select.dataset.groups !== signature) {
        select.dataset.groups = signature; select.replaceChildren();
        for (const [value,label] of [['',w(9)], ...groups.map(g=>[g,g])]) {
          const option = document.createElement('option'); option.value=value; option.textContent=label; select.append(option);
        }
        if (!groups.includes(category)) category = '';
        select.value=category;
      }
    }
    const items = category && tab === 'all' ? all.filter(item => item.group === category) : all;
    const {cols,size} = metricPageSize(), count = Math.max(1,Math.ceil(items.length/size));
    page = Math.max(0,Math.min(page,count-1));
    const visible = items.slice(page*size,(page+1)*size);
    const keys = JSON.stringify(visible.map(item=>item.key));
    grid.style.setProperty('--rc-cols',String(cols));
    if (force || keys !== lastKeys) {
      lastKeys = keys; grid.replaceChildren();
      for (const item of visible) {
        const card = document.createElement('div'); card.className='rc-card'; card.dataset.key=item.key;
        const label=document.createElement('span'), value=document.createElement('b');
        label.textContent=item.label; card.append(label,value); grid.append(card);
      }
    }
    for (const card of grid.children) {
      const item=visible.find(i=>i.key===card.dataset.key);
      if(item) card.querySelector('b').textContent=item.value;
    }
    pages.hidden = count <= 1;
    pages.querySelector('span').textContent=(page+1)+' / '+count;
    find('[data-page="-1"]').disabled=page===0;
    find('[data-page="1"]').disabled=page>=count-1;
    empty.hidden = items.length > 0;
  }
  function showTab(name) {
    if (!tabs.includes(name)) return;
    if (tab === 'map' && name !== 'map') restoreMap();
    tab=name; page=0; category=''; lastKeys='';
    localize();
    buttons.forEach(b=>{ const active=b.dataset.tab===tab; b.setAttribute('aria-selected',String(active)); b.tabIndex=active?0:-1; });
    find('.rc-panel').setAttribute('aria-labelledby','rc-tab-'+tab);
    grid.hidden= !['computer','selected','all'].includes(tab);
    filter.hidden=tab!=='all'; pages.hidden=true; mapHost.hidden=tab!=='map'; controls.hidden=tab!=='controls'; find('.rc-climb').hidden=tab!=='climb'; empty.hidden=true;
    if(tab==='map') { empty.hidden=mountMap(); }
    else render(true);
    requestAnimationFrame(()=>render(true));
  }
  function close() { if (dialog.open) dialog.close(); }
  function open(name='selected') {
    if (!isRiding()) return;
    if (!dialog.open) { dialog.showModal(); timer=setInterval(()=>render(),500); }
    showTab(name);
  }
  find('.rc-close').addEventListener('click',close);
  dialog.addEventListener('close',()=>{clearInterval(timer);timer=null;restoreMap();});
  nav.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    const i=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(tab)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    showTab(tabs[i]);buttons[i].focus();
  });
  select.addEventListener('change',()=>{category=select.value;page=0;render(true);});
  dialog.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{page+=Number(b.dataset.page);render(true);}));
  dialog.querySelectorAll('[data-zoom]').forEach(b=>b.addEventListener('click',()=>{
    zoom=b.dataset.zoom==='0'?0:Math.max(-2,Math.min(3,zoom+Number(b.dataset.zoom)));
    setMapZoom(zoom);refreshMap?.();
  }));
  dialog.querySelectorAll('[data-pacer]').forEach(b=>b.addEventListener('click',()=>{
    setPacerPercent(normalizePacerPercent(getPacerPercent()+Number(b.dataset.pacer)*5));render();
  }));
  dialog.querySelectorAll('[data-steer]').forEach(b=>b.addEventListener('click',()=>{
    find('.rc-steer-feedback').textContent=steer(b.dataset.steer)||'';
  }));
  find('.rc-end').addEventListener('click',()=>{close();endRide();});
  window.addEventListener('resize',()=>render(true));
  localize();
  return {open,close,refresh:()=>render(true),isClimbOpen:()=>dialog.open && tab==='climb'};
}
