import {isVrideRide, sortedVrideRides, canExportTcx, mergeRideLists} from './vride-history-store.mjs';

export function mountVrideHistory({dialog, getLocal, getCloud, getCheckpoints, getOwner,
  details, exportTcx, sync, remove, recover, canOpen = () => true}) {
  const list = dialog.querySelector('[data-vrh-list]');
  const notice = dialog.querySelector('[data-vrh-status]');
  const refresh = dialog.querySelector('[data-vrh-refresh]');
  const search = dialog.querySelector('[data-vrh-search]');
  let cloud = [], generation = 0, owner = null, loading = false;
  const status = text => { notice.textContent = text; };
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const date = value => {
    const d = new Date(value);
    return Number.isFinite(+d) ? d.toLocaleString('nl-NL', {dateStyle:'medium',timeStyle:'short'}) : 'Onbekende datum';
  };
  const metrics = ride => {
    const km = (Number(ride.distanceMeters) || 0) / 1000;
    const min = Math.round((Number(ride.durationSeconds) || 0) / 60);
    return km.toLocaleString('nl-NL',{maximumFractionDigits:2})+' km · '+min.toLocaleString('nl-NL')+' min';
  };
  function action(label, fn, disabled = false) {
    const b = element('button','vrh-action',label);
    b.type = 'button'; b.disabled = disabled;
    b.onclick = async () => {
      if (b.disabled || owner !== getOwner()) return;
      b.disabled = true;
      try { await fn(b); }
      catch (error) { status(error?.message || 'De actie is mislukt.'); }
      finally { if (b.isConnected) b.disabled = disabled; }
    };
    return b;
  }
  function card(ride, {remote = false, checkpoint = false} = {}) {
    const row = element('article','vrh-row');
    const heading = element('div','vrh-heading');
    const text = element('div');
    text.append(element('h3','',ride.routeName || 'vRide-rit'),
      element('p','',date(ride.startedAt)+' · '+metrics(ride)));
    heading.append(text);
    if (checkpoint || remote || ride.legacy) heading.append(element('span','vrh-badge',
      checkpoint ? 'Tussenstand' : remote ? 'Accountkopie' : 'Oude samenvatting'));
    const buttons = element('div','vrh-actions');
    const hasTcx = canExportTcx(ride);
    if (checkpoint) {
      buttons.append(action('Bewaar tussenstand', async () => { await recover(ride); render(); status('Tussenstand opgeslagen als rit.'); }));
      buttons.append(action('TCX exporteren', async () => status(await exportTcx(ride)), !hasTcx));
    } else {
      buttons.append(action('Details', () => details(ride)));
      buttons.append(action('TCX exporteren', async () => status(await exportTcx(ride)), !hasTcx));
      buttons.append(action('Strava sync', () => sync(ride, status), !hasTcx || !!ride.legacy));
      const removeButton = action('Verwijderen', b => remove(ride, b, message => { render(); status(message); }));
      removeButton.className += ' vrh-delete';
      buttons.append(removeButton);
    }
    row.append(heading, buttons);
    if (!hasTcx) row.append(element('p','vrh-note','Geen meetpunten beschikbaar voor TCX-export.'));
    if (checkpoint) row.append(element('p','vrh-note','Herstel bevat alleen de laatst bewaarde tussenstand.'));
    return row;
  }
  function render() {
    if (owner !== getOwner()) return;
    const local = getLocal().filter(isVrideRide);
    const localIds = new Set(local.map(r => r.id));
    const cloudById = new Map(cloud.map(r=>[r.id,r]));
    const rides = sortedVrideRides(mergeRideLists(local, cloud).map(r=>{
      const other=cloudById.get(r.id);
      return (other?.samples?.length||0)>(r.samples?.length||0)?other:r;
    }));
    const savedIds = new Set(rides.map(r => r.id));
    const checkpoints = getCheckpoints().filter(e => isVrideRide(e.ride) && !savedIds.has(e.ride.id))
      .sort((a,b) => (Date.parse(b.ride.startedAt)||0)-(Date.parse(a.ride.startedAt)||0));
    const combined = [...rides.map(ride=>({ride,remote:!localIds.has(ride.id)})), ...checkpoints.map(e=>({ride:e.ride,checkpoint:true}))].sort((a,b)=>(Date.parse(b.ride.startedAt)||0)-(Date.parse(a.ride.startedAt)||0));
    const query = String(search.value || '').trim().toLocaleLowerCase('nl-NL');
    const visible = combined.filter(({ride}) => !query || String(ride.routeName || 'vRide-rit').toLocaleLowerCase('nl-NL').includes(query));
    const rows = visible.map(({ride,...flags})=>card(ride,flags));
    if (!rows.length) rows.push(element('p','vrh-empty',query ? 'Geen ritten gevonden voor deze zoekopdracht.' : 'Geen vRide-ritten gevonden op dit apparaat of in de geladen accountkopie.'));
    list.replaceChildren(...rows);
    dialog.querySelector('[data-vrh-count]').textContent = rides.length+' opgeslagen '+(rides.length===1?'rit':'ritten')+
      (checkpoints.length ? ' · '+checkpoints.length+' tussenstanden' : '')+
      (query ? ' · '+visible.length+' gevonden' : '');
  }
  async function loadCloud() {
    const uid = getOwner(), token = ++generation;
    if (!uid) { status('Meld je aan om je accountkopie te controleren.'); return; }
    loading = true; refresh.disabled = true; status('Opgeslagen vRide-ritten worden opgehaald uit je account…');
    try {
      const rows = await getCloud(uid);
      if (token !== generation || uid !== getOwner() || !dialog.open) return;
      cloud = rows.filter(isVrideRide); render(); status('Accountkopie is bijgewerkt.');
    } catch (error) {
      if (token === generation && uid === getOwner()) status(error?.message || 'Accountkopie kon niet worden geladen.');
    } finally {
      if (token === generation) { loading = false; refresh.disabled = false; }
    }
  }
  function close() { ++generation; loading = false; refresh.disabled = false; if (dialog.open) dialog.close(); }
  function open({checkCloud = true} = {}) {
    if (!canOpen() || dialog.open) return;
    owner = getOwner(); cloud = []; search.value = ''; status(''); render(); dialog.showModal();
    if (checkCloud && owner) void loadCloud();
  }
  search.oninput = () => { render(); list.scrollTop = 0; };
  refresh.onclick = () => { if (!loading) void loadCloud(); };
  dialog.querySelector('[data-vrh-close]').onclick = close;
  dialog.addEventListener('close', () => { ++generation; loading = false; refresh.disabled = false; });
  async function afterDelete(message) {
    if (!dialog.open || owner !== getOwner()) return;
    if (owner) await loadCloud();
    if (dialog.open && owner === getOwner()) { render(); status(message); }
  }
  return {open, close, render, status, afterDelete};
}