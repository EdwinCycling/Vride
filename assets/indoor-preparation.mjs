const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
/** Stage data from the actually chosen route; unbounded/free rides never invent a finish. */
export function indoorPreparationSummary(route,{roundGoal=null,afterGoal='continue'}={}){
 const canSetRoundGoal=route?.rideOptions?.canSetRoundGoal===true,goal=canSetRoundGoal&&Number.isInteger(roundGoal)&&roundGoal>=1&&roundGoal<=99?roundGoal:null;
 const free=route?.type==='free',distance=finite(route?.distanceMeters)&&!free?route.distanceMeters:null,ascent=finite(route?.ascentMeters)&&!free?route.ascentMeters:null,eta=finite(route?.estimatedSeconds)&&!free?route.estimatedSeconds:null;
 return {name:route?.name||'Gekozen route',type:free?'free':(route?.type==='time-trial'||route?.timeTrial===true)?'time-trial':canSetRoundGoal?'loop':'route',perLap:canSetRoundGoal,distanceMeters:distance,ascentMeters:ascent,estimatedSeconds:eta,roundGoal:goal,afterGoal:goal!==null&&afterGoal==='stop'?'stop':'continue',plannedDistanceMeters:goal!==null&&distance!==null?goal*distance:null,plannedAscentMeters:goal!==null&&ascent!==null?goal*ascent:null,plannedSeconds:goal!==null&&eta!==null?goal*eta:null};
}
export function indoorCanStart({connected=false,transitioning=false}={}){return connected===true&&transitioning!==true;}

/** Standalone pacers are not active in a peloton event; an unconfigured profile cannot be enabled here. */
export function indoorQuickPacerState({racing=false,configured=false,enabled=false}={}){return racing===true?{checked:false,disabled:true,reason:'peloton'}:configured!==true?{checked:false,disabled:true,reason:'not-configured'}:{checked:enabled===true,disabled:false,reason:null};}


/** Keep only real, ordered route samples when carrying a preview across navigation. */
export function indoorProfilePoints(route,limit=96){
 const distance=route?.distanceMeters,source=route?.profile;
 if(!Number.isFinite(distance)||distance<=0||!Array.isArray(source)||source.length<2||limit<2)return [];
 if(!source.every((p,i)=>Number.isFinite(p?.distance)&&Number.isFinite(p?.elevation)&&
   p.distance>=0&&p.distance<=distance&&(i===0||p.distance>source[i-1].distance)))return [];
 const step=Math.max(1,Math.ceil((source.length-1)/(limit-1)));
 return source.filter((_,i)=>i%step===0||i===source.length-1).map(p=>({distance:p.distance,elevation:p.elevation}));
}
export function indoorProfileSvg(route){
 const points=indoorProfilePoints(route);
 if(points.length<2)return '';
 const low=Math.min(...points.map(p=>p.elevation)),high=Math.max(...points.map(p=>p.elevation));
 const line=points.map(p=>(8+344*p.distance/route.distanceMeters).toFixed(1)+','+
   (83-65*(p.elevation-low)/Math.max(1,high-low)).toFixed(1)).join(' ');
 const first=line.split(' ')[0].split(',')[0],last=line.split(' ').at(-1).split(',')[0];
 return '<svg viewBox="0 0 360 96" role="img" aria-label="Hoogteprofiel van de gekozen route">'+
   '<path d="M8 18H352 M8 50H352 M8 83H352" stroke="#b6cdbd" stroke-width="1"/>'+
   '<polygon points="'+first+',86 '+line+' '+last+',86" fill="#c6dfcc"/>'+
   '<polyline points="'+line+'" fill="none" stroke="#35795a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

