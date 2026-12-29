// Compact support for the tapered fictional Crown-side Snowridge connector.
// This is an edge footing, not a second pavement or a broad terrain owner.
// The ordinary support builder seeds at raw centre gap >=.8m; the narrow
// same-level approach can sit below that threshold while its verge is omitted.
export function planSnowridgeCompactFoundation({segment,positions,from,to,vergeValid,groundAt,clearFootprint,dryLandAt}){
 const snowridge=segment.id==='sceniclink-snowridge-crown-east'&&segment.snowridgeEastCrownSeparated&&segment.snowridgeEastCrownProfileTaper&&Math.abs(segment.lengthMeters-7828.159388627261)<=1e-6;
 // Independently native-verified dry shoreline beside the same connector, not
 // the bridge deck or the whole Crown loop. Exact authored geometry anchors.
 const near=(p,x,z)=>p?.length>=2&&Math.hypot(p[0]-x,p[1]-z)<1e-6;
 const crown=segment.id==='scenicloop-crown-0'&&segment.kind==='connector'&&segment.scenicArea==='crown'&&segment.from==='scenicloop-crown-n0'&&segment.to==='scenicloop-crown-n1'&&Math.abs(segment.lengthMeters-5145.099680348219)<=1e-6&&segment.mapPoints?.length===1816&&near(segment.mapPoints[0],-5406.804833913164,-20838.08915930496)&&near(segment.mapPoints.at(-1),-8940.787452604018,-17728.34556952854);
 if(!snowridge&&!crown)return [];
 const inWindow=m=>snowridge?m>=6600&&m<=7025:(m>=35&&m<=72)||(m>=930&&m<=1045);
 const rows=positions.length/6,plan=[],result=[];
 for(let i=0;i<rows;i++){
  const k=i*6,lx=positions[k],y=positions[k+1],lz=positions[k+2],rx=positions[k+3],ry=positions[k+4],rz=positions[k+5],cx=(lx+rx)/2,cz=(lz+rz)/2,span=Math.hypot(lx-rx,lz-rz),station=(from+(to-from)*i/(rows-1))*segment.lengthMeters;
  const anchor={x:cx,y:y-.12,z:cz,segmentId:segment.id,segmentProgressMeters:station,kind:segment.kind};
  // Match exact ordinary 7m asphalt only, never a clipped junction or the overpass.
  const centerGap=anchor.y-groundAt(cx,cz),eligible=inWindow(station)&&span>=6.9&&span<=7.1&&Math.abs(y-ry)<.02&&centerGap>=.15&&centerGap<.785&&(segment.sharedRoad?.ribbonScale(station/segment.lengthMeters)??1)>.999&&!segment.sharedRoad?.isSeam(station/segment.lengthMeters);
  const side=[];
  for(let s=0;s<2;s++){
   const sign=s===0?1:-1,nx=sign*(lx-rx)/(span||1),nz=sign*(lz-rz)/(span||1),ex=s===0?lx:rx,ez=s===0?lz:rz,ey=s===0?y:ry;
   const top={x:ex-nx*.015,y:ey-.012,z:ez-nz*.015},toe={x:ex+nx*.14,y:groundAt(ex+nx*.14,ez+nz*.14)-.035,z:ez+nz*.14};
   side.push(eligible&&Number.isFinite(toe.y)&&top.y-toe.y>=.15&&top.y-toe.y<=1.05?{top,toe,anchor}:null);
  }
  plan.push(side);
 }
 for(let i=1;i<rows;i++)for(let s=0;s<2;s++){
  if(vergeValid[(i-1)*2+s]&&vergeValid[i*2+s])continue;
  const a=plan[i-1][s],b=plan[i][s];if(!a||!b)continue;
  const faces=[[a.top,b.top,a.toe],[b.top,b.toe,a.toe]];
  if(!faces.every(face=>clearFootprint([a.anchor,b.anchor],face)&&face.every(p=>dryLandAt(p.x,p.z))))continue;
  result.push({side:s,from:a.anchor.segmentProgressMeters,to:b.anchor.segmentProgressMeters,faces});
 }
 return result;
}