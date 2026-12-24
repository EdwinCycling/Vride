// A separately declared authored bypass of the original source's doubled-back
// spur. All retained source station knots and coordinates are exact. No claim
// that the 151m connector is a measured road; its vertical controls were checked
// against the existing Environment Agency ground raster and OSM footprints.
import * as THREE from './vendor/three/0.160.0/build/three.module.js';
import {LECK_NATIVE,LECK_FRAME,LECK_NATIVE_EDGES} from './native-leckhampton-source.mjs';
export const LECK_CORRECTION_CUT=Object.freeze({fromM:10400,toM:11630,sourceRemovedM:1230});
const A=LECK_FRAME.toWorld(LECK_NATIVE.sample(LECK_CORRECTION_CUT.fromM)),B=LECK_FRAME.toWorld(LECK_NATIVE.sample(LECK_CORRECTION_CUT.toM));
const a=LECK_NATIVE.gradeAt(LECK_CORRECTION_CUT.fromM)/100,b=LECK_NATIVE.gradeAt(LECK_CORRECTION_CUT.toM)/100;
export const LECK_CORRECTION_CONTROLS=Object.freeze([[A.x,A.y,A.z],[A.x+A.tx*25,A.y+a*25,A.z+A.tz*25],[-10728,89.87,-9037],[-10761,90.62,-9043],[B.x-B.tx*25,B.y-b*25,B.z-B.tz*25],[B.x,B.y,B.z]].map(Object.freeze));
const curve=new THREE.CatmullRomCurve3(LECK_CORRECTION_CONTROLS.map(p=>new THREE.Vector3(...p)),false,'centripetal');curve.arcLengthDivisions=4000;
export const LECK_CORRECTION_LENGTH=curve.getLength();
const N=Math.ceil(LECK_CORRECTION_LENGTH/1.5),P=curve.getSpacedPoints(N),T=P.map((_,i)=>P[Math.min(N,i+1)].clone().sub(P[Math.max(0,i-1)]).normalize());
T[0].set(A.tx,A.ty,A.tz);T[N].set(B.tx,B.ty,B.tz);
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),mix=(x,y,t)=>x+(y-x)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function correctionPose(m){const f=clamp(m,0,LECK_CORRECTION_LENGTH)/LECK_CORRECTION_LENGTH*N,i=Math.min(N-1,Math.floor(f)),p=P[i].clone().lerp(P[i+1],f-i),t=T[i].clone().lerp(T[i+1],f-i).normalize();return {x:p.x,y:p.y,z:p.z,tx:t.x,ty:t.y,tz:t.z,authoredConnector:true};}
function correctionGrade(m){let p=correctionPose(m),g=100*p.ty/(Math.hypot(p.tx,p.tz)||1);return mix(mix(a*100,g,smooth(m/12)),b*100,1-smooth((LECK_CORRECTION_LENGTH-m)/12));}
const start=LECK_CORRECTION_CUT.fromM,end=LECK_CORRECTION_CUT.toM,cutStart=LECK_NATIVE_EDGES[0].lengthM,delta=LECK_CORRECTION_LENGTH-(end-start),L=LECK_NATIVE.lengthM+delta;
export const LECK_CORRECTED_LENGTH=L;
const toOriginal=d=>d<start?d:d>start+LECK_CORRECTION_LENGTH?d-delta:null;
export function correctedLeckPoseAt(d){d=clamp(d,0,L);const m=toOriginal(d);return m===null?correctionPose(d-start):LECK_FRAME.toWorld(LECK_NATIVE.sample(m));}
export function correctedLeckGradeAt(d){d=clamp(d,0,L);const m=toOriginal(d);return m===null?correctionGrade(d-start):LECK_NATIVE.gradeAt(m);}
// Do not resample the source road. Reuse its original knots on both retained ends.
const sourceKnots=LECK_NATIVE_EDGES[1].stationSamples.map(([m])=>m+cutStart),knots=[...sourceKnots.filter(m=>m<start-1e-7),start,...Array.from({length:N},(_,i)=>start+(i+1)*LECK_CORRECTION_LENGTH/N),...sourceKnots.filter(m=>m>end+1e-7).map(m=>m+delta)];
if(Math.abs(knots.at(-1)-L)>1e-7)knots.push(L);
export const LECK_CORRECTED_EDGE={...LECK_NATIVE_EDGES[1],lengthM:L-cutStart,stationSamples:knots.map(d=>{let p=correctedLeckPoseAt(d);return [d-cutStart,p.x,p.y,p.z];}),sampleAt:m=>correctedLeckPoseAt(cutStart+clamp(m,0,L-cutStart)),gradeAt:m=>correctedLeckGradeAt(cutStart+clamp(m,0,L-cutStart))};
const routeAscent=sample=>{let a=0,old=sample(0).y;for(let d=3;d<L;d+=3){let y=sample(d).y;a+=Math.max(0,y-old);old=y;}return a+Math.max(0,sample(L).y-old);};
export const LECK_CORRECTION_AUDIT={originalLengthM:LECK_NATIVE.lengthM,correctedLengthM:L,removedM:end-start,authoredLengthM:LECK_CORRECTION_LENGTH,lengthDifferenceM:delta,sourceRetainedM:LECK_NATIVE.lengthM-(end-start),startElevation:A.y,endElevation:B.y,sourceStartStationM:850,correctedAscentM:routeAscent(correctedLeckPoseAt),authored:true};
