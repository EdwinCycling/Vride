// Visual crank motion is independent of the race's measured power and speed.
const TAU=2*Math.PI, RPM_TO_RAD=TAU/60, HORIZONTAL=Math.PI/2;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function variation(id,salt){
  let h=2166136261;
  for(const char of String(id)+':'+salt)h=Math.imul(h^char.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

function targetCadence({riderId,powerWatts,speedMps,gradeRatio,ftpWatts,elapsedSeconds,cornerBraking}){
  const watts=Math.max(0,Number(powerWatts)||0), speed=Math.max(0,Number(speedMps)||0);
  const individual=variation(riderId,'cadence'), grade=Number(gradeRatio)||0;
  if(cornerBraking&&watts<35)return 0;
  if(watts>5){
    const effort=clamp(watts/Math.max(50,Number(ftpWatts)||200),0,1.3);
    return 70+13*effort+8*(individual-.5);
  }
  if(speed<.7||grade>=-.008)return 0;
  // On descents, some riders coast while others turn the pedals lightly.
  // Stable individual cycles keep the whole field from switching together.
  const cycle=20+14*variation(riderId,'cycle');
  const progress=((Math.max(0,Number(elapsedSeconds)||0)/cycle+variation(riderId,'offset'))%1);
  const coastShare=.18+clamp((-grade-.02)*3,0,.24);
  if(progress<coastShare)return 0;
  return 60+12*individual+clamp(speed/15,0,1)*5;
}

export function stepRacePedaling(previous,frame){
  const id=String(frame.riderId??'');
  const dt=clamp(Number(frame.dtSeconds)||0,0,.1);
  const target=targetCadence({...frame,riderId:id});
  if(!previous||previous.riderId!==id){
    const phase=target>0?TAU*variation(id,'phase'):HORIZONTAL+Math.PI*(variation(id,'phase')>.5?1:0);
    previous={riderId:id,phase,cadenceRpm:frame.paused?0:target,coastStopPhase:null};
  }
  if(frame.paused||dt===0)return previous;
  let {phase,cadenceRpm,coastStopPhase}=previous;
  if(target>0){
    coastStopPhase=null;
    const next=cadenceRpm+clamp(target-cadenceRpm,-55*dt,50*dt);
    phase+=(cadenceRpm+next)*.5*RPM_TO_RAD*dt;
    cadenceRpm=next;
  }else if(cadenceRpm>0){
    const omega=cadenceRpm*RPM_TO_RAD;
    if(coastStopPhase===null){
      const stoppingDistance=omega*omega/(2*6);
      coastStopPhase=HORIZONTAL+Math.ceil((phase+stoppingDistance-HORIZONTAL)/Math.PI)*Math.PI;
    }
    const remaining=Math.max(0,coastStopPhase-phase);
    const decel=remaining>0?omega*omega/(2*remaining):Infinity;
    if(!Number.isFinite(decel)||omega/decel<=dt){
      phase=coastStopPhase;cadenceRpm=0;
    }else{
      const next=Math.max(0,omega-decel*dt);
      phase+=(omega+next)*.5*dt;cadenceRpm=next/RPM_TO_RAD;
    }
  }
  return {riderId:id,phase,cadenceRpm,coastStopPhase};
}
