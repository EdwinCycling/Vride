const bounded=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function makeLanePreference({ step = 0.6, halfWidth = 2.45 } = {}) {
  let manual = null;
  return {
    activeTarget(){ return manual; },
    reset(){ manual=null; },
    nudge(direction, actualLateral=0) {
      if (direction!==-1 && direction!==1) return manual;
      const origin=manual ?? (Number.isFinite(actualLateral)?actualLateral:0);
      manual=bounded(Math.round((origin+direction*step)*100)/100,-halfWidth,halfWidth);
      return manual;
    },
  };
}

export function mountRaceSteeringUI(host, { isActive, actual, waiting=()=>false, onChange, limit=2.45 }) {
  const view=host.querySelector('i');
  const controls=Array.from(host.querySelectorAll('button[data-race-steer]'));
  const preference=makeLanePreference({halfWidth:limit});
  let previousVisual='', previousWaiting=null;
  function update(active=isActive()) {
    host.hidden=!active;
    if(!active)return;
    const value=Number(actual())||0;
    const marker=String(Math.round(bounded((value/limit+1)*50,0,100)));
    if(marker!==previousVisual){view.style.left=marker+'%';previousVisual=marker;}
    host.classList.toggle('race-steering-manual',preference.activeTarget()!=null);
    const blocked=preference.activeTarget()!=null && waiting();
    if(blocked!==previousWaiting){
      host.classList.toggle('race-steering-blocked',blocked);
      host.title=blocked ? (window.ICSA_I18N?.t('Waiting for space in the peloton') || 'Waiting for space in the peloton') : '';
      previousWaiting=blocked;
    }
  }
  function change(action){
    if (!isActive()) return false;
    if(action==='auto')preference.reset();
    else preference.nudge(action==='left'?-1:1,actual());
    onChange?.(preference.activeTarget());
    update(true);
    return true;
  }
  for(const control of controls) control.addEventListener('click',()=>change(control.dataset.raceSteer));
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    if(event.target instanceof Element && (event.target.closest('input,textarea,select,dialog,#settingsOverlay,[contenteditable="true"]') || (event.target.closest('button') && !host.contains(event.target))))return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      if(change(event.key==='ArrowLeft'?'left':'right'))event.preventDefault();
    }
  });
  return {update,change,reset(){preference.reset();update();},activeTarget:()=>preference.activeTarget()};
}
