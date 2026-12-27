// Glandon source-axis visual fillets; fixed common source corner list for every graphics tier.
import {planAuditedCoastFillets,makeCoastRenderStations} from './simulated-coast-fillets.mjs?v=3';
import {sellaRawRights,mapSellaRawMask,makeSellaRenderGround} from './simulated-sella-fillets.mjs?v=1';
import {planSimulatedBridges,planSimulatedAutomaticRoofs} from './simulated-road-structures.mjs?v=16';
import {matchSimulatedFranceTunnel} from './simulated-france-tunnels.mjs?v=1';
import {SIMULATED_GRANDMAISON_WATER_SOURCE as water} from './simulated-grandmaison-water-source.mjs?v=1';
const O=[954495.8,6459032.305],finite=Number.isFinite,waterRing=water.sourceRings.flat(),waterBox=[Math.min(...waterRing.map(p=>p[0]))-90,Math.min(...waterRing.map(p=>p[1]))-90,Math.max(...waterRing.map(p=>p[0]))+90,Math.max(...waterRing.map(p=>p[1]))+90];
export {makeCoastRenderStations as makeFranceRenderStations,makeSellaRenderGround as makeFranceRenderGround,sellaRawRights as franceRawRights,mapSellaRawMask as mapFranceRawMask};
const rows=road=>road.map(([x,y,z])=>({x,y,z}));
export function planFranceGlandonFillets(road,stations,{ground,origin,id,allowedCorners=null}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!finite(v)||Math.abs(v-O[i])>.001)||!(/^(sim-glandon-north-(forward|reverse)|sim-(reverse-)?marmotte-glandon)$/.test(id))||typeof ground!=='function'||road.length<10)return null;
 const s=road.map((_,i)=>stations.stationAtRow(i)),rights=sellaRawRights(road,false),raw=rows(road),protectedRows=new Set(),marks=new Set(),reasons={steep:0,water:0,tunnel:0,bridgeRoof:0};
 const rawBridge=planSimulatedBridges(raw,ground).bridge,rawRoof=planSimulatedAutomaticRoofs(raw,rights,ground);
 for(let i=0;i<raw.length;i++){const {x,y,z}=raw[i],r=rights[i],center=ground(x,z),a=ground(Math.fround(x-r.x*4.05),Math.fround(z-r.z*4.05)),b=ground(Math.fround(x+r.x*4.05),Math.fround(z+r.z*4.05));if(![center,a,b].every(finite)||Math.abs(y-center)>3.5||Math.min(a,b)>y+4.5||Math.max(y-a,y-b)>5.5){marks.add(i);reasons.steep++;}if(x>=waterBox[0]&&x<=waterBox[2]&&z>=waterBox[1]&&z<=waterBox[3]){marks.add(i);reasons.water++;}if(matchSimulatedFranceTunnel(origin,x,z)){marks.add(i);reasons.tunnel++;}if(rawBridge[i]||rawRoof[i]){marks.add(i);reasons.bridgeRoof++;}}
 for(const i of marks){let a=i,b=i;while(a>0&&s[i]-s[a-1]<=40)a--;while(b<road.length-1&&s[b+1]-s[i]<=40)b++;for(let j=a;j<=b;j++)protectedRows.add(j);}
 for(let i=0;i<3;i++){protectedRows.add(i);protectedRows.add(road.length-1-i);}
 if(allowedCorners)for(let i=1;i<road.length-1;i++)if(!allowedCorners.has(i))protectedRows.add(i);
 const maskTest=(p)=>{const a=rows(p.points),ar=sellaRawRights(p.points,false),actualBridge=planSimulatedBridges(a,ground).bridge,actualRoof=planSimulatedAutomaticRoofs(a,ar,ground),mappedBridge=mapSellaRawMask(rawBridge,stations,p.renderStations),mappedRoof=mapSellaRawMask(rawRoof,stations,p.renderStations);let bridgeMismatch=0,roofMismatch=0,tunnelMismatch=0;for(let i=0;i<a.length;i++){const bm=actualBridge[i]!==mappedBridge[i],rm=actualRoof[i]!==mappedRoof[i],j=Math.round(stations.rowAtStation(p.renderStations[i])),rawTunnel=matchSimulatedFranceTunnel(origin,raw[j].x,raw[j].z),renderTunnel=matchSimulatedFranceTunnel(origin,a[i].x,a[i].z),tm=(rawTunnel?.way??null)!==(renderTunnel?.way??null);bridgeMismatch+=bm;roofMismatch+=rm;tunnelMismatch+=tm;if(bm||rm||tm)for(let k=Math.max(0,j-8);k<=Math.min(road.length-1,j+8);k++)protectedRows.add(k);}return {bridgeMismatch,roofMismatch,tunnelMismatch};};
 for(let pass=0;pass<3;pass++){const p=planAuditedCoastFillets(road,stations,{ground,minTurnDeg:15,minRadius:6.5,maxStep:1.5,maxShiftM:.85,protectedCorners:protectedRows}),g=maskTest(p);if(!g.bridgeMismatch&&!g.roofMismatch&&!g.tunnelMismatch)return {...p,protection:{...reasons,protectedRows:protectedRows.size,structurePasses:pass+1,...g},visualOnly:true,sourceProfileUnchanged:true};}
 throw Error('Glandon audited visual fillet cannot preserve original source masks');
}

// F source corner identities accepted at every integer graphics detail 0..100, both directions.
export const GLANDON_CANONICAL_CORNERS=Object.freeze([143,145,374,388,845,1070,1071,1073,1074,1075,1099,1313,1366,1638,1665,1667,1692,1693,1694,1697,1699,1730,1785,1786,1828,1831,1832,1833,1846,1847,1848,1850,1864,1873,1874,1875,1895,1896,1918,1919,1925,2009,2018,2022,2143,2172,2181,2183,2186,2200,2203,2220,2409,2424,2430,2462]);
// Same geographic neighborhoods independently mapped and audited on the complete Marmotte source alignment.
export const MARMOTTE_GL_MARKED_CORNERS=Object.freeze([4624,4656,4677,4866,4883,4886,4900,4903,4905,4906,4914,4915,4943,5064,5065,5068,5077,5161,5167,5168,5190,5191,5192,5211,5212,5213,5236,5238,5239,5240,5253,5254,5255,5258,5356,5387,5389,5392,5393,5394,5419,5421,5448,5720,5773,5987,6011,6012,6013,6015,6016,6241,6698,6712,6941,6943]);
export function planCanonicalGlandonFillets(road,stations,args){const full=/^sim-(reverse-)?marmotte-glandon$/.test(args.id),list=full?MARMOTTE_GL_MARKED_CORNERS:GLANDON_CANONICAL_CORNERS;if(road.length!==(full?21906:2493))return null;const reverse=full?args.id==='sim-reverse-marmotte-glandon':args.id.endsWith('-reverse');const allowedCorners=new Set(list.map(i=>reverse?road.length-1-i:i));const p=planFranceGlandonFillets(road,stations,{...args,allowedCorners});if(!p||p.stats.accepted!==list.length)return null;return p;}
export const franceStationTextureV=(stations,row,tiles)=>stations.stationAtRow(row)/stations.lengthM*tiles;
