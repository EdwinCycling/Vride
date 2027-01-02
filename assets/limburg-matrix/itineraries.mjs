import {estimateRideEta} from '../../assets/route-eta.mjs';

// Fixed route stations are selected with the same wind-free ETA model as Vride.
// The reference rider is used only to choose the starts and stage boundaries.
export function limburgItineraries(matrix,streets){
  const points=matrix.points,total=matrix.distanceMeters;
  const height=s=>{
    let a=0,b=points.length-1;
    while(b-a>1){const m=(a+b)>>1;if(points[m][0]<=s)a=m;else b=m;}
    const p=points[a],q=points[b];
    return p[3]+(q[3]-p[3])*Math.max(0,Math.min(1,(s-p[0])/(q[0]-p[0]||1)));
  };
  const roadAt=s=>{
    let a=0,b=streets.length;
    while(a<b){const m=(a+b)>>1;if(streets[m].start<=s)a=m+1;else b=m;}
    const road=streets[a-1];
    return road&&s<=road.end?road:null;
  };
  const profile=[];
  for(let s=0;s<total;s+=25)profile.push([s,height(s)]);
  profile.push([total,height(total)]);
  const plan=estimateRideEta({profile,distanceMeters:total,surface:'road'});
  const candidates=plan.stations.filter(({m})=>{
    const road=roadAt(m);
    return m>1000&&m<total-1000&&road?.status==='gemapt'&&road.name&&
      !matrix.climbs.some(c=>m>=c.start-100&&m<=c.end+100);
  });
  const nearest=seconds=>candidates.reduce((best,p)=>
    !best||Math.abs(p.seconds-seconds)<Math.abs(best.seconds-seconds)?p:best,null);
  if(!candidates.length)throw Error('Geen geschikte grenzen voor Limburgse deelritten');
  const label=s=>roadAt(Math.min(total,s))?.name||'Rijksweg';
  const minutes=seconds=>Math.round(seconds/60);
  const cuts=[0,...[1,2,3,4].map(n=>nearest(plan.estimatedSeconds*n/5).m),total];
  if(cuts.some((s,i)=>i>0&&s<=cuts[i-1]))throw Error('Etappegrenzen zijn niet oplopend');
  const stages=cuts.slice(1).map((end,i)=>({
    id:'agr-etappe-'+(i+1),kind:'etappe',name:'Etappe '+(i+1)+'/5 · '+label(cuts[i])+' → '+label(end),
    reverseName:'Etappe '+(i+1)+'/5 terug · '+label(end)+' → '+label(cuts[i]),
    start:cuts[i],end
  }));
  const half=total/2;
  const halves=[
    {id:'agr-helft-1',kind:'halve-rit',name:'Eerste helft · start → halverwege',
      reverseName:'Eerste helft terug · halverwege → start',start:0,end:half},
    {id:'agr-helft-2',kind:'halve-rit',name:'Tweede helft · halverwege → finish',
      reverseName:'Tweede helft terug · finish → halverwege',start:half,end:total}
  ];
  const finishes=[50,70,90,110].map((target,i)=>{
    const p=nearest(plan.estimatedSeconds-target*60),duration=minutes(plan.estimatedSeconds-p.seconds);
    return {id:'agr-finishrit-'+(i+1),kind:'finishrit',
      name:'Finishrit · ca. '+duration+' min · '+label(p.m)+' → Rijksweg',
      reverseName:'Vanaf finish · Rijksweg → '+label(p.m),start:p.m,end:total};
  });
  return [...stages,...halves,...finishes];
}
