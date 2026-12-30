import {isHistoricHerriotEdge} from './landscape-objects/placement-era.mjs?v=1';
// Event decorations only: these stations reference existing timing data; they never advance a route.
const num=Number.isFinite, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export const PASS_CLEARANCE=Object.freeze({headroom:4.85,postBeyondEdge:2.05,boardWidth:2.36,boardHeight:1.55});
const widthOf=kind=>kind==='track'?4.5:kind==='sand'?3.1:kind==='trail'?1.3:3.5;
export function vergeClearance(index,x,z,radius,margin=.42) {
  if(!index)return true;
  const near=index.nearest(x,z,10+radius);
  return !near||near.d>=widthOf(near.kind)+radius+margin;
}
export function eventDescriptors(graph){
  const events=[],seen=new Set(),nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  for(const s of graph.segments){
    const c=s.climb,start=c?.startMeters,end=c?.summitMeters,len=end-start;
    if(!c||s.logicalOnly||isHistoricHerriotEdge(s.id)||seen.has(s.id)||!num(start)||!num(end)||start<0||end>s.lengthMeters+.01||len<500||!(c.ascentMeters>=50))continue;
    seen.add(s.id);
    const top=c.summitElevationMeters??nodes.get(s.to)?.elevationMeters??s.elevationProfile?.at(-1)?.[1];
    if(!num(top))continue;
    const pass={name:c.name,category:String(c.category??''),provisional:c.categoryStatus==='provisional',height:Math.round(top),km:len/1000,gain:Math.round(c.ascentMeters),avg:c.ascentMeters/len*100};
    const push=(kind,segment,station,dir,stats=pass)=>events.push({kind,id:segment.id,station,dir,stats,limit:segment.lengthMeters});
    push('climb',s,start+Math.min(34,len*.018),1);
    push('approach',s,end-Math.min(250,len*.18),1);
    push('summit',s,end,1);
    push('descent',s,end-Math.min(72,len*.07),-1,{...pass,reverse:true});
    // Only the signed descent leaving *this* pass, not every downhill or connector on the map.
    for(const d of graph.segments){
      if(d.from!==s.to||d.kind!=='gpx-descent'||d.logicalOnly||isHistoricHerriotEdge(d.id)||d.lengthMeters<500||d.id===s.id)continue;
      const bottom=d.elevationProfile?.at(-1)?.[1]??nodes.get(d.to)?.elevationMeters;
      const descent=top-bottom;if(!(descent>35))continue;
      push('descent',d,Math.min(58,d.lengthMeters*.04),1,{...pass,km:d.lengthMeters/1000,gain:Math.round(descent),avg:descent/d.lengthMeters*100});
    }
  }
  return events;
}
// Local frame has +z toward the approaching cyclist and +x on their right.
export function worldCorner(p,x,z){
  return {x:p.x-p.tz*x-p.tx*z,z:p.z+p.tx*x-p.tz*z};
}
export function layoutFrame(layout,station){
  if(!layout)return null;
  const r=clamp(station/layout.segment.lengthMeters,0,1),row=layout.row(r);
  const dx=row.a[0]-row.b[0],dz=row.a[2]-row.b[2],width=Math.hypot(dx,dz);
  if(width<.2)return null;
  return {x:(row.a[0]+row.b[0])/2,y:(row.a[1]+row.b[1])/2,z:(row.a[2]+row.b[2])/2,tx:dz/width,tz:-dx/width,half:width/2};
}
export function planPassFurniture(graph,frameAt,{clear=()=>true,ground=()=>NaN}={}){
  const out=[],centres=[];
  for(const e of eventDescriptors(graph)){
    const arch=e.kind==='summit', offsetChoices=arch?[0,-3,-7,-12,-18,-24,-36]:[0,4,9,16,-7,26];
    const valid=(p,x,z,r)=>{const a=worldCorner(p,x,z);return clear(a.x,a.z,r);};
    for(const delta of offsetChoices){
      const station=clamp(e.station+delta,0,e.limit),p=frameAt(e.id,station);if(!p)continue;
      const norm=Math.hypot(p.tx,p.tz);if(!(norm>.1)||![p.x,p.y,p.z,p.half].every(num))continue;
      const f={...p,tx:p.tx*e.dir/norm,tz:p.tz*e.dir/norm};
      const span=f.half+PASS_CLEARANCE.postBeyondEdge, boardX=f.half+1+PASS_CLEARANCE.boardWidth/2;
      if(arch&&![-span,span].every(x=>valid(f,x,0,.60)))continue;
      // Check the whole sign footprint, including corners in a bend. Left verge is an explicit fallback.
      const basesFor=side=>(arch?[-span,span]:[-.76,.76].map(dx=>side*boardX+dx)).map(x=>{
        const pt=worldCorner(f,x,arch?0:-.09),height=ground(pt.x,pt.z,f.y);
        return {x,dy:num(height)?height-f.y:-.16};
      });
      const viable=arch?[1]:[1,-1].filter(sign=>[-1,0,1].every(k=>valid(f,sign*boardX+k*(PASS_CLEARANCE.boardWidth/2-.06),0,.19)));
      if(!viable.length)continue;
      // The road cuts into a slope: choose the other safe verge if the default side is an actual cliff.
      const cost=side=>Math.max(...basesFor(side).map(a=>Math.abs(a.dy)+(a.dy>.45?10:0)));
      const side=viable.length===2&&cost(viable[0])>2.5&&cost(viable[1])+.8<cost(viable[0])?viable[1]:viable[0];
      const bases=basesFor(side);
      if(!arch&&bases.some(a=>a.dy>1||a.dy< -6))continue;
      const centre=worldCorner(f,arch?0:boardX*side,0);
      if(centres.some(v=>Math.hypot(v.x-centre.x,v.z-centre.z)<(arch?14:3.2)))continue;
      const decks=[];
      if(arch){
        for(const sign of [-1,1])for(const nearZ of [3.6,6.6,9.6]){
          // Each 2.9-m panel samples the approach itself, not the plane of the arch in a hairpin.
          const scale=frameAt(e.id,clamp(station-1,0,e.limit)),metric=scale?Math.hypot(f.x-scale.x,f.z-scale.z):1;
          const q=frameAt(e.id,clamp(station-nearZ/Math.max(.15,metric),0,e.limit));if(!q)continue;
          const near=q.half+1.23, far=near+1.75;
          const footprint=[near-.26,far+.05].every(x=>[-1.42,0,1.42].every(z=>valid(q,sign*x,z,.16)));
          const base=worldCorner(q,sign*(near+far)/2,0), terrain=ground(base.x,base.z,q.y);
          if(!footprint||(num(terrain)&&(terrain>q.y+.35||terrain<q.y-3.1)))continue;
          decks.push({frame:q,side:sign,near,far,terrain:num(terrain)?terrain:q.y-.3,index:decks.length});
        }
      }
      out.push({...e,f,station,span,boardX:side*boardX,decks,bases,
        remaining:e.kind==='approach'?Math.max(1,Math.round((e.station+Math.min(250,e.stats.km*1000*.18))-station)):null});
      centres.push(centre);break;
    }
  }
  return out;
}
// The separate Tuesday ride uses the same station numbers as its climb HUD, including its 6,800 m timing line.
export function standalonePassGraph(data,lapLength,heightAt){
  const c=data.climbs?.[0];if(!c||lapLength<=c.summitMeters+500)return {nodes:[],segments:[]};
  const h=heightAt(c.summitMeters),base=heightAt(0),descentLength=lapLength-c.summitMeters;
  return {nodes:[{id:'t-base',elevationMeters:base},{id:'t-summit',elevationMeters:h}],segments:[
    {id:'t-climb',from:'t-base',to:'t-summit',lengthMeters:c.summitMeters,climb:{...c,summitElevationMeters:h},elevationProfile:[[0,base],[c.summitMeters,h]]},
    {id:'t-descent',kind:'gpx-descent',from:'t-summit',to:'t-base',lengthMeters:descentLength,elevationProfile:[[0,h],[descentLength,base]]}]};
}
