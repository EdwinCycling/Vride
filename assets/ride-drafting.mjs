/** A small, continuous wake model for riders on the same road. */
export function riderDraft(gap,lateralGap,strength=1){
  if(![gap,lateralGap,strength].every(Number.isFinite)||gap<=.5||gap>=16||Math.abs(lateralGap)>=1.08)return 1;
  const longitudinal=gap<4?.42-.04*(gap-.5)/3.5:gap<8?.38-.09*(gap-4)/4:.29*(16-gap)/8;
  const lateral=1-(lateralGap/1.08)**2;
  return Math.max(.4,1-longitudinal*lateral*Math.max(.75,Math.min(1.25,strength)));
}
export function pacerDraftState(riders,gapTo,lane){
  let factor=1,id=null,name='',gapMeters=null;
  for(const rider of riders){
    if(rider.pending||rider.finished)continue;
    const gap=gapTo(rider),candidate=riderDraft(gap,Number(rider.lane)-lane);
    if(candidate<factor){factor=candidate;id=rider.id;name=rider.config?.name||rider.id;gapMeters=gap;}
  }
  return {factor,id,name,gapMeters,active:factor<.995};
}
