import {fitHudPanel, isCompactHudDock, compactHudPanelBudget} from './ride-hud-pagination.mjs?v=1';

/** Dock existing HUD widgets without changing ride state or registering per-frame handlers. */
export function mountRideHudLayout() {
  const landing = document.getElementById('landing');
  if (!landing || document.getElementById('rideHudDock')) return;
  const dock = document.createElement('div');
  dock.id = 'rideHudDock';
  dock.hidden = true;
  dock.innerHTML = `
    <div class="ride-dock-controls"></div>
    <div class="ride-dock-body">
      <div class="ride-dock-lane ride-dock-info"></div>
      <div class="ride-dock-lane ride-dock-center"></div>
      <div class="ride-dock-lane ride-dock-route"></div>
    </div>
    <div class="ride-dock-footer"></div>`;
  document.body.append(dock);
  const placed = new Map();
  const slots = Object.fromEntries(['controls', 'info', 'center', 'route', 'footer'].map(slot => [slot, dock.querySelector('.ride-dock-' + slot)]));
  const compact = () => isCompactHudDock(window.innerWidth, window.innerHeight);
  const groups = {
    controls: ['.icsa-home', '#ctl', '#rideTimeClock', '#rideActionRow'],
    info: ['#metrics', '#zoneHud', '.race-hud', '#timeTrialHud', '#trackLapHud', '#windRose', '#climbKmMarker'],
    center: ['#routeStartPrompt', '#worldCircuitHud', '#welcomeToast', '#riderGreeting'],
    route: ['#junctionSign', '#surfaceStatus', '#liveRouteStatus', '#climbEventHud', '#rideGpxMap', '#pacerPanel', '#onlineRidersPanel'],
    footer: ['#rideProfilePanel', '#consentBanner']
  };
  const metrics=document.getElementById('metrics');
  let fitQueued=false;
  const panelStates=new WeakMap(), observedPanels=new WeakSet();
  function fitPanels(){
    const body=dock.querySelector('.ride-dock-body');
    const bottom=body.getBoundingClientRect().bottom;
    for(const panel of dock.querySelectorAll('.race-hud, #pacerPanel')){
      if(panel.hidden||getComputedStyle(panel).display==='none')continue;
      const lane=panel.parentElement;
      const gap=parseFloat(getComputedStyle(lane).rowGap)||5;
      const others=[...lane.children].filter(n=>n!==panel&&!n.hidden&&getComputedStyle(n).display!=='none');
      const reserved=others.reduce((sum,n)=>sum+(n===metrics?48:n.getBoundingClientRect().height)+gap,0);
      const available=panel.id==='pacerPanel' && compact() && lane===slots.footer
        ? compactHudPanelBudget(window.innerHeight)
        : Math.max(0,bottom-lane.getBoundingClientRect().top-reserved-4);
      let state=panelStates.get(panel);
      if(!state){state={index:0,count:1};panelStates.set(panel,state);}
      fitHudPanel(panel,available,state,scheduleFit);
    }
  }
  function observePanel(panel){
    if(observedPanels.has(panel))return;
    observedPanels.add(panel);
    sizes.observe(panel);
    const observer=new MutationObserver(scheduleFit);
    observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
    for(const list of panel.querySelectorAll('[data-list], #pacerRows'))observer.observe(list,{childList:true});
  }
  function fitMetrics(){
    if(dock.hidden||!metrics||!slots.info.contains(metrics))return;
    const body=dock.querySelector('.ride-dock-body'),info=slots.info;
    const bottom=body.getBoundingClientRect().bottom,top=info.getBoundingClientRect().top;
    const gap=parseFloat(getComputedStyle(info).rowGap)||5;
    const others=[...info.children].filter(n=>n!==metrics&&getComputedStyle(n).display!=='none'&&!n.hidden);
    const available=Math.max(0,bottom-top-others.reduce((sum,n)=>sum+n.getBoundingClientRect().height+gap,0)-4);
    const width=info.clientWidth-4,columns=Math.max(1,Math.min(4,Math.floor(width/78)));
    const sections=[...metrics.querySelectorAll('.metric-group')];
    const cells=sections.flatMap(s=>[...s.querySelectorAll('.metric')]);
    let more=metrics.querySelector('.metric-more');if(more)more.remove();
    for(const cell of cells)cell.classList.remove('metric-fit-hidden');
    metrics.style.setProperty('--metric-columns',String(columns));
    // Measure the actual layout, including the space occupied by other widgets.
    metrics.classList.add('has-room-for-groups');
    const tooTall=()=>metrics.getBoundingClientRect().height>available+.5;
    if(tooTall())metrics.classList.remove('has-room-for-groups');
    if(tooTall()){
      more=document.createElement('button');more.type='button';more.className='metric-more';
      more.title=window.ICSA_I18N?.t('All metrics')||'All metrics';
      more.onclick=()=>document.getElementById('showAllMetrics')?.click();metrics.append(more);
      let hidden=0;
      for(let i=cells.length-1;i>=0&&tooTall();i--){
        cells[i].classList.add('metric-fit-hidden');more.textContent='+'+(++hidden);
      }
    }
  }
  function fitLayout(){
    fitQueued=false;
    if(dock.hidden)return;
    fitPanels();
    fitMetrics();
  }
  function scheduleFit(){if(!fitQueued){fitQueued=true;requestAnimationFrame(fitLayout);}}
  function update() {
    const riding = landing.classList.contains('hidden');
    dock.hidden = !riding;
    if (!riding) {
      // Restore existing layout on route selection / ride end, including the account panel.
      for (const [node, mark] of placed) {
        const launcherHead = node.id === 'onlineRidersPanel' && landing.querySelector('#launcherCommunityHost');
        if (launcherHead) launcherHead.append(node);
        else if (mark.parentNode) mark.before(node);
        mark.remove();
      }
      placed.clear();
      return;
    }
    const layout = compact() ? {
      ...groups,
      route: groups.route.filter(selector => selector !== '#pacerPanel'),
      footer: ['#pacerPanel', ...groups.footer]
    } : groups;
    for (const [group, selectors] of Object.entries(layout)) {
      const expected = selectors.map(selector => document.querySelector(selector)).filter(Boolean);
      expected.forEach((node, index) => {
        if(node.closest('[data-ride-menu-map-host]'))return;
        if (!placed.has(node)) {
          const mark = document.createComment('ride widget: ' + (node.id || node.className));
          node.before(mark);
          placed.set(node, mark);
        }
        // Insert in order without moving an already correctly placed element (focus stays put).
        if (slots[group].children[index] !== node) slots[group].insertBefore(node, slots[group].children[index] ?? null);
        if(node.matches('.race-hud, #pacerPanel'))observePanel(node);
      });
    }
    scheduleFit();
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; update(); });
  }
  new MutationObserver(schedule).observe(landing, { attributes: true, attributeFilter: ['class'] });
  // Some widgets are lazily inserted into body after the ride starts.
  new MutationObserver(schedule).observe(document.body, { childList: true });
  const launcher = landing.querySelector('.launcher-head');
  if (launcher) new MutationObserver(schedule).observe(launcher, { childList: true });
  if(metrics)new MutationObserver(records=>{
    if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>!n.classList?.contains('metric-more'))))scheduleFit();
  }).observe(metrics,{childList:true});
  const sizes=new ResizeObserver(scheduleFit);
  sizes.observe(dock.querySelector('.ride-dock-body'));
  if(metrics)sizes.observe(metrics);
  for(const id of ['windRose','zoneHud','timeTrialHud','trackLapHud']){
    const node=document.getElementById(id);if(node)sizes.observe(node);
  }
  window.addEventListener('resize',() => { schedule(); scheduleFit(); });
  update();
}
mountRideHudLayout();
