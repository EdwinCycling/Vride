// A small, measured-terrain-supported native render apron for the designed
// world connector. The route itself remains the authored world connector;
// this helper only translates its terminal 150 m into Albula's local frame.
export const ALBULA_CONNECTOR_NATIVE_PREROLL_METERS=150;
// Keep ownership at 150 m, but preserve 75 m of pavement ahead in reverse.
export const ALBULA_CONNECTOR_NATIVE_LOOKAHEAD_METERS=225;

const finitePoint=p=>Array.isArray(p)&&p.length>=4&&p.slice(0,4).every(Number.isFinite);
const mix=(a,b,t)=>a+(b-a)*t;

function sampleStation(samples,d){
  let lo=0,hi=samples.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(samples[mid][0]<d)lo=mid;else hi=mid;}
  const a=samples[lo],b=samples[hi],t=Math.max(0,Math.min(1,(d-a[0])/(b[0]-a[0]||1)));
  return [d,mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)];
}

function covered(east,north,tiles){
  return tiles.some(tile=>{
    const b=tile?.bounds;
    return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&
      east>=b[0]&&east<=b[2]&&north>=b[1]&&north<=b[3];
  });
}

/**
 * Return the exact terminal connector slice only when its whole road/shoulder
 * corridor is covered by the native terrain tiles. Returns null (fail closed)
 * rather than inventing or extrapolating Swiss LiDAR outside coverage.
 */
export function createAlbulaConnectorNativeTail(connector,{offset,origin,terrainTiles,
    lengthMeters=ALBULA_CONNECTOR_NATIVE_PREROLL_METERS,halfWidthMeters=6.5,sampleEveryMeters=5}={}){
  const source=connector?.nativeStationSamples,total=Number(connector?.lengthMeters);
  if(!Array.isArray(source)||source.length<2||!Number.isFinite(total)||total<=0||
     !Array.isArray(offset)||offset.length<2||!offset.slice(0,2).every(Number.isFinite)||
     !Array.isArray(origin)||origin.length<2||!origin.slice(0,2).every(Number.isFinite)||
     !Array.isArray(terrainTiles)||!terrainTiles.length||!source.every(finitePoint))return null;
  const length=Math.min(ALBULA_CONNECTOR_NATIVE_LOOKAHEAD_METERS,Number(lengthMeters));
  if(!Number.isFinite(length)||length<1||source[0][0]>0||source.at(-1)[0]<total-.05)return null;
  const start=total-length;
  const sampleAt=d=>sampleStation(source,Math.max(0,Math.min(total,d)));
  const supportedAt=d=>{
    const p=sampleAt(d),before=sampleAt(Math.max(start,d-2.5)),after=sampleAt(Math.min(total,d+2.5));
    const dx=after[1]-before[1],dz=after[3]-before[3],norm=Math.hypot(dx,dz)||1,nx=-dz/norm,nz=dx/norm;
    for(const side of [-halfWidthMeters,0,halfWidthMeters]){
      const localX=p[1]+nx*side-offset[0],localZ=p[3]+nz*side-offset[1];
      if(!covered(origin[0]+localX,origin[1]-localZ,terrainTiles))return false;
    }
    return true;
  };
  const checks=Math.ceil(length/Math.max(1,sampleEveryMeters));
  for(let i=0;i<=checks;i++)if(!supportedAt(start+length*i/checks))return null;

  const stations=[sampleAt(start),...source.filter(p=>p[0]>start&&p[0]<total),sampleAt(total)];
  const localStations=stations.map(([d,x,y,z])=>[d-start,x-offset[0],y,z-offset[1]]);
  return {
    id:'albula-world-approach-native-tail',name:'Designed connector — native transition support',
    from:'albula-connector-tail-start',to:'albula-node-surava',lengthMeters:length,
    points:localStations.map(([,x,,z])=>[x,z]),stations:localStations.map(([d])=>d),
    elevationProfile:localStations.map(([d,,y])=>[d,y]),
    nativeStationSamples:localStations.map(([d,x,y,z])=>[d,x,y,z]),
    syntheticSupport:true,source:'Synthetic support for designed world connector; source LiDAR unchanged',
    allowedDirections:{forward:true,reverse:true}
  };
}

/** Local path distance for the native-owned part of connector travel. */
export function albulaConnectorTailProgress(state,connectorLength,tailLength){
  if(state?.segmentId!=='albula-world-approach'||!Number.isFinite(state.segmentProgressMeters)||
     !Number.isFinite(connectorLength)||!Number.isFinite(tailLength)||tailLength<=0)return null;
  const p=state.segmentProgressMeters,reverse=state.fromNodeId==='albula-node-surava';
  if(reverse)return p>=0&&p<=tailLength?p:null;
  const start=connectorLength-tailLength;
  return p>=start&&p<=connectorLength?p-start:null;
}

