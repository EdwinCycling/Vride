/** Lightweight frame samples: a report per window, not per-frame logging. */
export function createFramePacingReport({windowMs=10000}={}){
 let start=null,frames=[],worst=0,worstAt=null,prior={scene:0,render:0,hud:0},atWorst=prior;
 let long25=0,long50=0,snapshotMs=0,snapshotFrames=0,lastSnapshot=null;
 function reset(){
  start=null;frames=[];worst=0;worstAt=null;atWorst=prior;prior={scene:0,render:0,hud:0};
  long25=long50=snapshotMs=snapshotFrames=0;lastSnapshot=null;
 }
 function snapshot(started,end){
  if(start===null||!Number.isFinite(started)||!Number.isFinite(end)||end<started)return;
  lastSnapshot={start:started,end};snapshotMs=Math.max(snapshotMs,end-started);
 }
 function record({now,delta,at}){
  if(!Number.isFinite(now)||!Number.isFinite(delta)||delta<=0)return null;
  if(start===null){start=now;return null;} // exclude the handoff into the ride
  if(delta>25)long25++;
  if(delta>50)long50++;
  if(lastSnapshot&&now>=lastSnapshot.end){
   if(delta>25&&now-delta<=lastSnapshot.end&&lastSnapshot.start<=now)snapshotFrames++;
   lastSnapshot=null;
  }
  frames.push(delta);
  if(delta>worst){worst=delta;worstAt=at;atWorst=prior;}
  if(now-start<windowMs||!frames.length)return null;
  const n=frames.length,sorted=frames.sort((a,b)=>a-b),nth=q=>sorted[Math.ceil(q*n)-1];
  const result={frames:n,frameP50:nth(.50),frameP95:nth(.95),frameP99:nth(.99),worstFrame:worst,
    slowFrames25:long25,slowFrames50:long50,worstAtMeters:worstAt,
    precedingSceneMs:atWorst.scene,precedingRenderMs:atWorst.render,precedingHudMs:atWorst.hud,
    maxCheckpointMs:snapshotMs,slowCheckpointFrames:snapshotFrames,...(atWorst.gpu?{precedingGpuCallMs:atWorst.gpu.drawMs,precedingLodMs:atWorst.gpu.lodMs,precedingGeometryDelta:atWorst.gpu.geometryDelta,precedingTextureDelta:atWorst.gpu.textureDelta,precedingProgramDelta:atWorst.gpu.programDelta,precedingDrawCalls:atWorst.gpu.drawCalls,precedingTriangles:atWorst.gpu.triangles}: {})};
  reset();start=now;return result;
 }
 return {record,snapshot,reset,endFrame(scene,render,hud,gpu){prior={scene,render,hud,gpu};}};
}
