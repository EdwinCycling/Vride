// Existing standalone Huez cross-slope support: extend only over exact, audited
// rows of that same physical climb in the complete Marmotte route packets.
const BOTTOM=[-15425.7001953125,14417.7001953125],TOP=[-13029.7998046875,10267.7998046875];
const scope=Object.freeze({
 'sim-marmotte-glandon':[21906,20074,21905,0],
 'sim-reverse-marmotte-glandon':[21906,0,1831,1],
 'sim-marmotte-croix':[22246,20414,22245,0],
 'sim-reverse-marmotte-croix':[22246,0,1831,1],
 'sim-combo-marmotte-glandon-huez':[23745,20074,23744,2,21905],
 'sim-combo-marmotte-croix-huez':[24085,20414,24084,2,22245],
 'sim-combo-marmotte-glandon-huez-return':[23738,0,3663,2,1832],
 'sim-combo-marmotte-croix-huez-return':[24078,0,3663,2,1832]
});
const near=(p,anchor)=>Array.isArray(p)&&Math.hypot(p[0]-anchor[0],p[2]-anchor[1])<=5;
export function marmotteHuezShoulderInterval(route,id){
 const q=scope[id],road=route?.road,origin=route?.terrainOriginEPSG2154;
 if(!q||!road||!route?.stations||!Array.isArray(origin)||Math.abs(origin[0]-954495.8)>.001||Math.abs(origin[1]-6459032.305)>.001)return null;
 const [count,a,b,kind,top]=q;if((count&&road.length!==count)||b>=road.length)return null;
 if(!near(road[a],kind===1?TOP:BOTTOM)||!near(road[b],kind===0?TOP:BOTTOM)||(kind===2&&!near(road[top],TOP)))return null;
 const start=route.stations.stationAtRow(a),end=route.stations.stationAtRow(b);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>start?Object.freeze({start,end,sourceRows:[a,b]}):null;
}
export function marmotteHuezShoulderSpan(interval,a,b){return !!interval&&Number.isFinite(a)&&Number.isFinite(b)&&a>=interval.start-1e-6&&b<=interval.end+1e-6&&b>a;}

// Two-pass companions share near-coincident but nonidentical lane axes.
// Do not relax the all-level footprint guard or emit partial repairs there.
export function marmotteHuezShoulderEnabled(route,id){return /^sim-(reverse-)?marmotte-(glandon|croix)$/.test(id)?marmotteHuezShoulderInterval(route,id):null;}
