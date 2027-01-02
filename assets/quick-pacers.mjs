const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function normalizeQuickPacers(profiles) {
  if (!Array.isArray(profiles)) return [];
  const seen = new Set();
  return profiles.slice(0, 5).filter(p => p && typeof p === 'object').map((p, index) => {
    let id = String(p.id || `pacer-${index + 1}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || `pacer-${index + 1}`;
    if (seen.has(id)) { let suffix=index+1; do { id=`pacer-${suffix++}`; } while(seen.has(id)); }
    seen.add(id);
    return {id, name:String(p.name || `Visma pacer ${index + 1}`).trim().replace(/\s+/g,' ').slice(0,28) || `Visma pacer ${index + 1}`,
      enabled:p.enabled !== false, buddy:p.buddy === true, watts:Math.max(50, Math.min(800, Math.round(Number(p.watts) || 225))),
      scale:Math.max(.7, Math.min(1.35, Number(p.scale) || 1))};
  });
}

export function quickPacerMarkup(profiles, {disabled=false, open=false}={}) {
  const rows = normalizeQuickPacers(profiles);
  return `<details class="quick-pacer-editor" data-quick-pacer-editor${open?' open':''}><summary>Pacers instellen</summary><fieldset${disabled?' disabled':''}>
    ${rows.map(p=>`<div class="quick-pacer-row" data-quick-pacer-id="${escape(p.id)}" data-scale="${p.scale}">
      <label class="quick-pacer-name">Naam<input data-quick-pacer-field="name" maxlength="28" value="${escape(p.name)}"></label>
      <label class="quick-pacer-watts">Vermogen (W)<input data-quick-pacer-field="watts" type="number" min="50" max="800" step="5" value="${p.watts}"></label>
      <button type="button" data-quick-pacer-remove="${escape(p.id)}" aria-label="Verwijder ${escape(p.name)}" title="Verwijder ${escape(p.name)}">×</button>
      <label class="quick-pacer-enabled"><input type="checkbox" data-quick-pacer-field="enabled"${p.enabled?' checked':''}> Actief</label>
      <label class="quick-pacer-buddy"><input type="checkbox" data-quick-pacer-field="buddy"${p.buddy?' checked':''}> Fietsmaat</label>
    </div>`).join('')}
    <div class="quick-pacer-actions">
      <button type="button" data-quick-pacer-preset>160 / 170 / 180 W</button>
      <button type="button" data-quick-pacer-add${rows.length>=5?' disabled':''}>+ Pacer toevoegen</button>
    </div>
    </fieldset></details>`;
}

export function quickPacerPreset(){
  return [160,170,180].map(w=>({id:'visma-'+w,name:'Pacer '+w+' W',enabled:true,buddy:false,watts:w,scale:1}));
}

export function focusQuickPacerAction(host, action, removedIndex=0){
  const rows=host.querySelectorAll('[data-quick-pacer-field="name"]');
  const removes=host.querySelectorAll('[data-quick-pacer-remove]');
  const target=action==='add'?rows[rows.length-1]:action==='remove'&&removes.length
    ?removes[Math.min(removedIndex,removes.length-1)]
    :host.querySelector(action==='preset'?'[data-quick-pacer-preset]':'[data-quick-pacer-add]');
  (target&&!target.disabled?target:host.querySelector('[data-quick-pacer-preset]'))?.focus();
}

export function readQuickPacers(root) {
  return normalizeQuickPacers([...root.querySelectorAll('[data-quick-pacer-id]')].map(row=>({
    id:row.dataset.quickPacerId, enabled:row.querySelector('[data-quick-pacer-field="enabled"]').checked,
    name:row.querySelector('[data-quick-pacer-field="name"]').value,
    watts:row.querySelector('[data-quick-pacer-field="watts"]').value,
    buddy:row.querySelector('[data-quick-pacer-field="buddy"]').checked,
    scale:Number(row.dataset.scale)||1
  })));
}

export function changeQuickPacers(button, profiles, makeId=()=>`pacer-${Date.now()}`) {
  const rows=normalizeQuickPacers(profiles);
  if (button.matches('[data-quick-pacer-add]') && rows.length<5) {
    rows.push({id:makeId(),name:`Visma pacer ${rows.length+1}`,enabled:true,buddy:false,watts:225,scale:1});
  } else if (button.matches('[data-quick-pacer-remove]')) {
    return rows.filter(p=>p.id!==button.dataset.quickPacerRemove);
  }
  return rows;
}
