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
