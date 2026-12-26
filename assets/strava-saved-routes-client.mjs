export const SAVED_ROUTES_CONSENT='strava-saved-routes-read-v1';
const validId=id=>typeof id==='string'&&/^[1-9]\d{0,29}$/.test(id);
export function stravaRouteId(value){
  if(validId(value))return value;
  try{const u=new URL(String(value));if(u.protocol!=='https:'||!['strava.com','www.strava.com'].includes(u.hostname)||u.port||u.username||u.password)return null;
    return /^\/routes\/([1-9]\d{0,29})\/?$/.exec(u.pathname)?.[1]||null;
  }catch{return null;}
}

/** Saved routes are loaded on demand, in memory, for the current account only. */
export function createSavedRoutesClient({ownerId,getOwner,request}){
  let state={phase:'idle',routes:[],nextPage:1,hasMore:true,message:'',retryAt:null},generation=0,task=null,closed=false;
  const listeners=new Set(),alive=()=>!closed&&!!ownerId&&getOwner()===ownerId;
  const snapshot=()=>({...state,routes:[...state.routes]});
  const emit=()=>{if(alive())for(const fn of listeners)fn(snapshot());};
  async function call(path,options){
    if(!alive())throw Error('Account gewijzigd.');
    const response=await request(path,options),body=await response.json().catch(()=>({}));
    if(!alive())throw Error('Account gewijzigd.');
    if(!response.ok){const error=Error(body.error||'Strava is niet beschikbaar.');error.status=response.status;error.retryAt=body.retryAt;throw error;}
    return body;
  }
  async function loadMore(){
    if(!alive()||!state.hasMore||task)return task;
    if(state.retryAt>Date.now()){emit();return;}
    const gen=generation;state={...state,phase:'loading',message:'Opgeslagen routes laden.',retryAt:null};emit();
    const work=(async()=>{try{
      const body=await call('/api/strava/saved-routes?page='+state.nextPage);
      if(gen!==generation)return;
      if(!Array.isArray(body.routes)||typeof body.hasMore!=='boolean')throw Error('Ongeldig antwoord van Strava.');
      const routes=new Map(state.routes.map(r=>[r.id,r]));for(const r of body.routes)if(validId(r.id))routes.set(r.id,r);
      state={phase:'ready',routes:[...routes.values()],nextPage:state.nextPage+1,hasMore:body.hasMore,message:'',retryAt:null};
    }catch(error){if(gen!==generation)return;
      const scope=error.message==='route_scope_required';
      state={...state,phase:scope?'scope':'error',retryAt:error.retryAt||null,
        message:scope?'Geef Strava toestemming om je privé-routes te lezen.':error.status===429?
          'Strava heeft de aanvraaglimiet bereikt. Probeer het later opnieuw.':error.message==='connect_strava_first'?
          'Koppel eerst je Strava-rittensync.':'Opgeslagen routes konden niet worden geladen.'};
    }finally{if(gen===generation){task=null;emit();}}})();
    task=work;return work;
  }
  async function getRoute(input){
    const id=stravaRouteId(input);if(!id)throw Error('Vul een geldige Strava-routelink of een route-ID in.');
    const existing=state.routes.find(r=>r.id===id);
    if(existing?.polyline)return existing;
    const body=await call('/api/strava/saved-route?id='+id);if(!validId(body.route?.id))throw Error('Route niet beschikbaar.');
    if(!alive())throw Error('Account gewijzigd.');
    const routes=new Map(state.routes.map(r=>[r.id,r]));routes.set(id,body.route);state={...state,routes:[...routes.values()]};emit();return body.route;
  }
  async function authorize(){
    const body=await call('/api/strava/start-routes',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({consentVersion:SAVED_ROUTES_CONSENT})});
    if(!body.url)throw Error('Strava-autorisatie kon niet worden gestart.');return body.url;
  }
  return {snapshot,loadMore,getRoute,authorize,
    ensure(){if(state.phase==='idle')return loadMore();},
    subscribe(fn){listeners.add(fn);fn(snapshot());return()=>listeners.delete(fn);},
    destroy(){closed=true;generation++;listeners.clear();state={phase:'idle',routes:[],nextPage:1,hasMore:true,message:'',retryAt:null};task=null;}};
}

export function redirectToStrava(url){
  const target=new URL(url);if(target.protocol!=='https:'||target.hostname!=='www.strava.com'||target.pathname!=='/oauth/authorize')throw Error('Ongeldige Strava-autorisatie.');
  sessionStorage.setItem('vride-strava-return','/ride.html');location.assign(target.href);
}
