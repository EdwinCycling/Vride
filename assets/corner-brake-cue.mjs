// Countdown estimates use the same lateral-acceleration envelope as the speed
// planner. Once a braking episode starts its displayed time can only decrease.
import {CORNER_PLANNING_DECEL} from './ride-cornering.js';
export function forecastCornerBraking(constraints,station,speed){
  if(!Array.isArray(constraints)||!Number.isFinite(station)||!Number.isFinite(speed)||speed<1)return null;
  let onset=Infinity,target=null,tightest=Infinity;
  for(const p of constraints){
    if(!Number.isFinite(p.station)||!Number.isFinite(p.targetSpeed)||p.targetSpeed<=0||p.station<station-4)continue;
    const distance=Math.max(0,p.station-station);
    const limit=Math.sqrt(p.targetSpeed**2+2*CORNER_PLANNING_DECEL*distance);
    if(limit<tightest){tightest=limit;target={distance,speed:p.targetSpeed};}
    if(speed>p.targetSpeed)onset=Math.min(onset,Math.max(0,distance-(speed**2-p.targetSpeed**2)/(2*CORNER_PLANNING_DECEL))/speed);
  }
  if(!target||!Number.isFinite(onset))return null;
  return {onset,remaining:Math.max(.1,(speed-target.speed)/CORNER_PLANNING_DECEL)};
}
export function createCornerBrakeCue(){
  let braking=false,releaseFor=0,finishedFor=0,remaining=null,warning=null;
  function step({active=false,deceleration=0,forecast=null,dt=0}={}){
    if(!active){braking=false;releaseFor=finishedFor=0;remaining=warning=null;return null;}
    dt=Number.isFinite(dt)?Math.max(0,Math.min(dt,.25)):0;
    const actual=Number.isFinite(deceleration)&&deceleration>.08;
    if(actual){
      if(!braking){remaining=Number.isFinite(forecast?.remaining)?forecast.remaining:null;finishedFor=0;}
      else if(remaining!==null)remaining=Math.max(0,remaining-dt);
      braking=true;releaseFor=0;warning=null;
      return {phase:'braking',seconds:remaining};
    }
    if(braking){
      releaseFor+=dt;
      if(releaseFor<.25)return {phase:'braking',seconds:remaining};
      braking=false;finishedFor=1.2;remaining=null;
    }
    if(finishedFor>0){finishedFor=Math.max(0,finishedFor-dt);return {phase:'finished',seconds:0};}
    if(forecast&&forecast.onset>0&&forecast.onset<=5){
      warning=warning===null?forecast.onset:Math.min(forecast.onset,Math.max(0,warning-dt));
      return {phase:'warning',seconds:warning};
    }
    warning=null;return null;
  }
  return {step};
}
