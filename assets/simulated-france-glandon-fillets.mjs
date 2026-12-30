// Glandon source-axis visual fillets; fixed common source corner list for every graphics tier.
import {planAuditedCoastFillets,makeCoastRenderStations} from './simulated-coast-fillets.mjs?v=5';
import {sellaRawRights,mapSellaRawMask,makeSellaRenderGround} from './simulated-sella-fillets.mjs?v=2';
import {planSimulatedBridges,planSimulatedAutomaticRoofs} from './simulated-road-structures.mjs?v=17';
import {matchSimulatedFranceTunnel} from './simulated-france-tunnels.mjs?v=1';
import {SIMULATED_GRANDMAISON_WATER_SOURCE as water} from './simulated-grandmaison-water-source.mjs?v=1';
const O=[954495.8,6459032.305],finite=Number.isFinite,waterRing=water.sourceRings.flat(),waterBox=[Math.min(...waterRing.map(p=>p[0]))-90,Math.min(...waterRing.map(p=>p[1]))-90,Math.max(...waterRing.map(p=>p[0]))+90,Math.max(...waterRing.map(p=>p[1]))+90];
export {makeCoastRenderStations as makeFranceRenderStations,makeSellaRenderGround as makeFranceRenderGround,sellaRawRights as franceRawRights,mapSellaRawMask as mapFranceRawMask};
const rows=road=>road.map(([x,y,z])=>({x,y,z}));
export function planFranceGlandonFillets(road,stations,{ground,origin,id,allowedCorners=null,cornerLimits=new Map()}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!finite(v)||Math.abs(v-O[i])>.001)||!(/^(sim-glandon-north-(forward|reverse)|sim-(reverse-)?marmotte-(glandon|croix))$/.test(id)||(allowedCorners instanceof Set&&/^sim-galibier-north-(forward|reverse)$/.test(id)))||typeof ground!=='function'||road.length<10)return null;
 const s=road.map((_,i)=>stations.stationAtRow(i)),rights=sellaRawRights(road,false),raw=rows(road),protectedRows=new Set(),marks=new Set(),reasons={steep:0,water:0,tunnel:0,bridgeRoof:0};
 const rawBridge=planSimulatedBridges(raw,ground).bridge,rawRoof=planSimulatedAutomaticRoofs(raw,rights,ground);
 for(let i=0;i<raw.length;i++){const {x,y,z}=raw[i],r=rights[i],center=ground(x,z),a=ground(Math.fround(x-r.x*4.05),Math.fround(z-r.z*4.05)),b=ground(Math.fround(x+r.x*4.05),Math.fround(z+r.z*4.05));if(![center,a,b].every(finite)||Math.abs(y-center)>3.5||Math.min(a,b)>y+4.5||Math.max(y-a,y-b)>5.5){marks.add(i);reasons.steep++;}if(x>=waterBox[0]&&x<=waterBox[2]&&z>=waterBox[1]&&z<=waterBox[3]){marks.add(i);reasons.water++;}if(matchSimulatedFranceTunnel(origin,x,z)){marks.add(i);reasons.tunnel++;}if(rawBridge[i]||rawRoof[i]){marks.add(i);reasons.bridgeRoof++;}}
 for(const i of marks){let a=i,b=i;while(a>0&&s[i]-s[a-1]<=40)a--;while(b<road.length-1&&s[b+1]-s[i]<=40)b++;for(let j=a;j<=b;j++)protectedRows.add(j);}
 for(let i=0;i<3;i++){protectedRows.add(i);protectedRows.add(road.length-1-i);}
 if(allowedCorners)for(let i=1;i<road.length-1;i++)if(!allowedCorners.has(i))protectedRows.add(i);
 const maskTest=(p)=>{const a=rows(p.points),ar=sellaRawRights(p.points,false),actualBridge=planSimulatedBridges(a,ground).bridge,actualRoof=planSimulatedAutomaticRoofs(a,ar,ground),mappedBridge=mapSellaRawMask(rawBridge,stations,p.renderStations),mappedRoof=mapSellaRawMask(rawRoof,stations,p.renderStations);let bridgeMismatch=0,roofMismatch=0,tunnelMismatch=0;for(let i=0;i<a.length;i++){const bm=actualBridge[i]!==mappedBridge[i],rm=actualRoof[i]!==mappedRoof[i],j=Math.round(stations.rowAtStation(p.renderStations[i])),rawTunnel=matchSimulatedFranceTunnel(origin,raw[j].x,raw[j].z),renderTunnel=matchSimulatedFranceTunnel(origin,a[i].x,a[i].z),tm=(rawTunnel?.way??null)!==(renderTunnel?.way??null);bridgeMismatch+=bm;roofMismatch+=rm;tunnelMismatch+=tm;if(bm||rm||tm)for(let k=Math.max(0,j-8);k<=Math.min(road.length-1,j+8);k++)protectedRows.add(k);}return {bridgeMismatch,roofMismatch,tunnelMismatch};};
 for(let pass=0;pass<3;pass++){const p=planAuditedCoastFillets(road,stations,{ground,minTurnDeg:15,minRadius:6.5,maxStep:1.5,maxShiftM:.85,protectedCorners:protectedRows,cornerLimits}),g=maskTest(p);if(!g.bridgeMismatch&&!g.roofMismatch&&!g.tunnelMismatch)return {...p,protection:{...reasons,protectedRows:protectedRows.size,structurePasses:pass+1,...g},visualOnly:true,sourceProfileUnchanged:true};}
 throw Error('Glandon audited visual fillet cannot preserve original source masks');
}

// F source corner identities accepted at every integer graphics detail 0..100, both directions.
export const GLANDON_CANONICAL_CORNERS=Object.freeze([143,145,374,388,845,1070,1071,1073,1074,1075,1099,1313,1366,1638,1665,1667,1692,1693,1694,1697,1699,1730,1785,1786,1828,1831,1832,1833,1846,1847,1848,1850,1864,1873,1874,1875,1895,1896,1918,1919,1925,2009,2018,2022,2143,2172,2181,2183,2186,2200,2203,2220,2409,2424,2430,2462]);
// Same geographic neighborhoods independently mapped and audited on the complete Marmotte source alignment.
export const MARMOTTE_GL_MARKED_CORNERS=Object.freeze([4624,4656,4677,4866,4883,4886,4900,4903,4905,4906,4914,4915,4943,5064,5065,5068,5077,5161,5167,5168,5190,5191,5192,5211,5212,5213,5236,5238,5239,5240,5253,5254,5255,5258,5356,5387,5389,5392,5393,5394,5419,5421,5448,5720,5773,5987,6011,6012,6013,6015,6016,6241,6698,6712,6941,6943]);
// Independently selected full-course safe source corners at every graphics detail and direction.
export const MARMOTTE_GL_BROAD_CORNERS=Object.freeze([154,652,1088,1262,1268,1811,2567,2883,4246,4290,4336,4443,4507,4508,4560,4580,4581,4591,4624,4656,4677,4859,4863,4864,4866,4883,4886,4900,4903,4905,4906,4914,4915,4943,5064,5065,5068,5077,5161,5167,5168,5190,5191,5192,5211,5212,5213,5236,5238,5239,5240,5253,5254,5255,5258,5356,5387,5389,5392,5393,5394,5419,5421,5448,5720,5773,5987,6007,6011,6012,6013,6015,6016,6241,6698,6712,6941,6943,7254,7724,7729,7730,8594,8596,8597,8598,8599,8601,8831,8833,8834,8835,8837,9701,9702,9703,9705,9745,9746,9747,9748,9789,9922,9923,9924,9925,9926,9933,9935,9978,9979,9992,9993,9994,9995,9996,9997,10190,10358,10611,10825,11847,11928,11937,12007,12061,12116,12117,12118,12119,12120,12223,12250,12632,12633,12634,12635,12645,12646,12647,12648,12649,13040,13048,13078,13525,13559,13619,13629,13658,13660,13662,13663,13667,13701,13702,13703,13704,13822,13920,13922,13943,13944,13945,13998,13999,14000,14005,14006,14007,14020,14165,14256,14262,14361,14409,14723,14732,15234,15284,15327,15945,16135,16242,16243,16244,16245,16246,16272,18712,18729,19194,20071,20072,20074,21280,21299,21300,21301,21367,21461,21513,21515,21569,21739,21805,21813,21814,21815,21816,21817,21854,21855,21856,21857]);
export const MARMOTTE_CROIX_BROAD_CORNERS=Object.freeze([154,652,1088,1262,1268,1811,2567,2883,4246,4281,4290,4443,4508,4560,4565,4568,4631,4632,4988,5021,5022,5023,5432,5433,5491,5523,5526,5575,5582,5583,5650,5651,5652,5653,5654,5694,5696,5751,5752,5798,5806,5809,5810,5886,5899,7917,7985,8018,8343,8344,8420,8474,8475,8476,8477,8478,8585,8586,8587,8588,8589,8591,8615,8617,8618,8619,8620,8621,8622,8644,8648,8679,8681,8682,8934,8936,8937,8938,8939,8941,9171,9173,9174,9175,9176,9177,10041,10042,10043,10045,10085,10086,10087,10088,10090,10129,10262,10263,10264,10265,10266,10273,10275,10318,10319,10332,10333,10334,10335,10336,10337,10530,10698,10951,11165,12187,12268,12346,12347,12401,12455,12456,12457,12458,12459,12460,12563,12972,12973,12974,12975,12985,12986,12987,12988,12989,13388,13418,13865,13879,13899,13959,13969,13998,14000,14002,14003,14007,14041,14042,14043,14044,14046,14162,14253,14260,14262,14283,14284,14285,14338,14339,14340,14345,14346,14347,14360,14361,14505,14596,14602,14701,14749,15063,15072,15574,15578,15644,15667,16373,16418,16475,16582,16583,16584,16585,16586,16612,19052,19069,19534,20411,20412,20414,21620,21639,21640,21641,21707,21801,21853,21855,21909,22021,22079,22145,22153,22154,22155,22156,22157,22194,22195,22196,22197]);
// Four source-local high-angle gaps in the existing canonical corner set.
// Identical raw triplets are required before adding anything; the full course
// independently resamples the same geographic road in the other direction.
export const GLANDON_LOCAL_HAIRPINS=Object.freeze({
 2182:[[-5437.2001953125,1663.4000244140625,-6763.2998046875],[-5434.39990234375,1664.4000244140625,-6755.7998046875],[-5426.7001953125,1665.199951171875,-6755.7001953125]],
 2201:[[-5309.2001953125,1678.800048828125,-6820],[-5301.2998046875,1679.5999755859375,-6820.5],[-5297.10009765625,1680.5,-6815]],
 2202:[[-5301.2998046875,1679.5999755859375,-6820.5],[-5297.10009765625,1680.5,-6815],[-5300.60009765625,1681.300048828125,-6807.89990234375]],
 // Row 2389 holds at D5: source bank guard 40m downstream.
});
export const MARMOTTE_GL_LOCAL_HAIRPINS=Object.freeze({
 4904:[[-5425.2001953125,1665.4000244140625,-6756.10009765625],[-5433.10009765625,1664.5,-6755],[-5436.7001953125,1663.5999755859375,-6761.7998046875]],
 // Row 4885 remains protected: the independent full-route shoulder
 // envelope rejected both the nominal and bounded longer-approach fillet.
 4884:[[-5301.89990234375,1681.5,-6807],[-5297.60009765625,1680.5999755859375,-6813.5],[-5300,1679.800048828125,-6819.7001953125]],
 // Row 4697 passed at high detail but remains protected at D35.
});
const LOCAL_CORNER_LIMITS=Object.freeze({minRadius:4.5,maxStep:.6,maxShiftM:1.15});
function matchedLocalHairpins(road,reverse,source){const out=new Map();for(const [key,expected] of Object.entries(source??{})){const i=reverse?road.length-1-Number(key):Number(key),triplet=reverse?[...expected].reverse():expected;if(!triplet.every((p,j)=>road[i-1+j]?.every((v,k)=>Math.abs(v-p[k])<1e-8)))return null;out.set(i,LOCAL_CORNER_LIMITS);}return out;}
export function planCanonicalGlandonFillets(road,stations,args){
 const gl=/^sim-(reverse-)?marmotte-glandon$/.test(args.id),croix=/^sim-(reverse-)?marmotte-croix$/.test(args.id),full=gl||croix;
 if(road.length!==(gl?21906:croix?22246:2493))return null;
 const list=gl?MARMOTTE_GL_BROAD_CORNERS:croix?MARMOTTE_CROIX_BROAD_CORNERS:GLANDON_CANONICAL_CORNERS,reverse=full?args.id.includes('-reverse-'):args.id.endsWith('-reverse');
 const run=(items,cornerLimits=new Map())=>{const allowedCorners=new Set(items.map(i=>reverse?road.length-1-i:i));for(const i of cornerLimits.keys())allowedCorners.add(i);const p=planFranceGlandonFillets(road,stations,{...args,allowedCorners,cornerLimits});return p?.stats.accepted===allowedCorners.size?p:null;};
 // A detail-tier or changed-source failure retains the prior complete canonical
 // set; never allow a partly accepted new list. Croix is geographically separate.
 if(!croix&&args.localHairpins!==false){const extra=matchedLocalHairpins(road,reverse,gl?MARMOTTE_GL_LOCAL_HAIRPINS:GLANDON_LOCAL_HAIRPINS);if(extra?.size)try{const p=run(list,extra);if(p)return {...p,localHairpins:extra.size};}catch{/* audited baseline below */}}
 if(gl){try{return run(list)??run(MARMOTTE_GL_MARKED_CORNERS);}catch{return run(MARMOTTE_GL_MARKED_CORNERS);}}return run(list);
}
export const franceStationTextureV=(stations,row,tiles)=>stations.stationAtRow(row)/stations.lengthM*tiles;
