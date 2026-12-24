/** Visual-only cockpit response. No trainer commands, grade, road steering,
 * speed, or power modifications. Standing is inferred from sustained changes
 * in measured power, never a claim about actual rider posture. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=(a,b,dt,tau)=>a+(b-a)*(-Math.expm1(-dt/tau));
export function createCockpitEffortMotion(){
 let short=null,long=null,warm=0,enter=0,exit=0,stable=0,standing=false,armed=true,rearm=0,amount=0,yaw=0,brake=0,phase=0,brakeEntry=null,brakeHold=0,brakeHud=null;
 function step({powerWatts,active=true,cockpit=true,reducedMotion=false,curvature=0,aheadCurvature=0,cornerTrimDecel=0,speedBeforeTrim=null,speedAfterTrim=null,cadence=0,dt=0}={}){
  dt=Number.isFinite(dt)?clamp(dt,0,.1):0;
  const enabled=active&&cockpit&&!reducedMotion;
  const valid=enabled&&typeof powerWatts==='number'&&Number.isFinite(powerWatts)&&powerWatts>=0&&powerWatts<=2500;
  if(!valid){short=long=null;warm=enter=exit=stable=rearm=0;standing=false;armed=true;}
  else{
   if(short===null){short=long=powerWatts;}
   const priorShort=short;
   short=ease(short,powerWatts,dt,.75);
   long=ease(long,powerWatts,dt,standing?9:14);
   warm+=dt;
   const delta=short-long,threshold=Math.max(55,long*.30);
   if(!standing){
    if(!armed){rearm=delta<Math.max(25,long*.12)?rearm+dt:0;if(rearm>=1.0){armed=true;rearm=0;}}
    enter=armed&&warm>=6&&short>=125&&delta>=threshold?enter+dt:Math.max(0,enter-2*dt);
    if(enter>=.9){standing=true;armed=false;enter=exit=stable=rearm=0;}
   }else{
    const low=short<95||delta<Math.max(20,long*.1);
    exit=low?exit+dt:Math.max(0,exit-2*dt);
    const slope=dt>0?Math.abs(short-priorShort)/dt:Infinity;
    stable=slope<8?stable+dt:Math.max(0,stable-2*dt);
    if(exit>=1.35||stable>=5){standing=false;enter=exit=stable=0;}
   }
  }
  amount=ease(amount,valid&&standing?1:0,dt,standing?.45:.7);
  const c=enabled&&Number.isFinite(curvature)?curvature:0;
  const a=enabled&&Number.isFinite(aheadCurvature)?aheadCurvature:0;
  // Actual signed road curvature dominates. Anticipation only if aligned or
  // current curvature is near zero; an opposite following bend cannot yank yaw.
  const blend=Math.abs(c)<.003?.30*a:.82*c+.18*(Math.sign(a)===Math.sign(c)?a:c);
  const yawTarget=enabled?clamp(-blend*2.35,-.145,.145):0;
  yaw=ease(yaw,yawTarget,dt,.26);
  const brakeTarget=enabled&&Number.isFinite(cornerTrimDecel)?clamp(cornerTrimDecel/2.6,0,1):0;
  brake=ease(brake,brakeTarget,dt,brakeTarget>brake?.12:.30);
  // Only an actual trim starts/updates the episode. Speed values are measured
  // immediately before/after virtual corner braking, not grade-induced slowdown.
  const realTrim=active&&cockpit&&Number.isFinite(cornerTrimDecel)&&cornerTrimDecel>.015&&Number.isFinite(speedBeforeTrim)&&speedBeforeTrim>0&&Number.isFinite(speedAfterTrim)&&speedAfterTrim>=0&&speedAfterTrim<speedBeforeTrim;
  if(!active||!cockpit){brakeEntry=null;brakeHold=0;brakeHud=null;}
  else if(realTrim){
   if(brakeEntry===null)brakeEntry=speedBeforeTrim;
   const difference=Math.max(0,brakeEntry-speedAfterTrim);
   brakeHud=difference*3.6>=.1?{visible:true,deltaKmh:difference*3.6,percent:clamp(difference/brakeEntry*100,0,100)}:null;brakeHold=1.6;
  }else if(brakeHold>0){brakeHold=Math.max(0,brakeHold-dt);if(brakeHold===0){brakeEntry=null;brakeHud=null;}}
  if(!enabled&&reducedMotion){amount=yaw=brake=0;phase=0;}
  const rpm=Number.isFinite(cadence)?clamp(cadence,0,140):0;
  phase=(phase+dt*rpm*Math.PI/60)%(2*Math.PI);
  const sway=enabled?Math.sin(phase)*amount:0;
  return {standing:valid&&standing,amount,shortPower:short,longPower:long,positionX:clamp(sway*.014,-.014,.014),lift:.065*amount,closer:.055*amount,yaw:clamp(yaw,-.145,.145),roll:clamp(sway*.028,-.028,.028),brakeLever:clamp(brake,0,1),brakeHud};
 }
 return {step};
}
