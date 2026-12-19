
const finite = n => typeof n==='number' && Number.isFinite(n);
export const createRideEnergy=()=>({workKj:0,covered:0,paired:0,zones:[],lastActive:false});
export function updateRideEnergy(a,watts,hr,dt,limits=[]) {
  if(!finite(watts)||watts<0||!finite(dt)||dt<=0||dt>3) return;
  const kj=watts*dt/1000; a.workKj+=kj; a.covered+=dt;
  if(!finite(hr)||hr<=0||!Array.isArray(limits)||!limits.length)return;
  const ix=limits.filter(p=>finite(p)&&hr>=p).length;
  const z=a.zones[ix]??(a.zones[ix]={seconds:0,kj:0});z.seconds+=dt;z.kj+=kj;a.paired+=dt;
}
export function estimateRideKcal(kj){return finite(kj)&&kj>=0?kj/(4.184*.24):null}
export function rideHourRate(v,seconds,covered){
  return finite(v)&&v>=0&&finite(seconds)&&seconds>0&&finite(covered)&&covered>=seconds*.8 ? v*3600/seconds:null;
}
export function rideDisplayFormat(s={},language='en') {
  const rideDateFormat=['dmy','ymd','mdy'].includes(s.rideDateFormat)?s.rideDateFormat:(language.startsWith('en')?'mdy':'dmy');
  const rideDecimalFormat=['comma','point'].includes(s.rideDecimalFormat)?s.rideDecimalFormat:'auto';
  const rideUnitFormat=s.rideUnitFormat==='us'?'us':'metric';
  const locale=rideDecimalFormat==='comma'?'nl-NL':rideDecimalFormat==='point'?'en-GB':language;
  const numberFormats=new Map();
  const number=(v,d=0)=>{
    if(!finite(v))return '-';
    if(!numberFormats.has(d))numberFormats.set(d,new Intl.NumberFormat(locale,{useGrouping:false,minimumFractionDigits:d,maximumFractionDigits:d}));
    return numberFormats.get(d).format(v);
  };
  const units={'km':'mi','km/h':'mph','m':'ft'}, scale={'km':.621371192,'km/h':.621371192,'m':3.280839895};
  const unit=u=>rideUnitFormat==='us'?(units[u]??u):u;
  const convert=(v,u)=>finite(v)&&rideUnitFormat==='us'?v*(scale[u]??1):v;
  const withUnit=(v,u,d=0)=>!finite(v)?'-':number(convert(v,u),d)+' '+unit(u);
  const two=x=>String(x).padStart(2,'0');
  function date(v,time=false){
    if(v==null||v==='')return '-';
    const x=new Date(v); if(!Number.isFinite(+x))return '-';
    const [day,mo,yr]=[two(x.getDate()),two(x.getMonth()+1),x.getFullYear()];
    const d=rideDateFormat==='ymd'?[yr,mo,day].join('-'):rideDateFormat==='mdy'?[mo,day,yr].join('/'):[day,mo,yr].join('-');
    return time?d+' '+two(x.getHours())+':'+two(x.getMinutes()):d;
  }
  return {preferences:{rideDateFormat,rideDecimalFormat,rideUnitFormat},number,unit,convert,withUnit,date};
}
