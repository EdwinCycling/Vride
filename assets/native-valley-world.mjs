import * as THREE from './vendor/three/0.160.0/build/three.module.js';
import {nativeValleyControls,createNativeLoop,createRigidRegionFrame,splitNativeLoop} from './native-loop-region.mjs';
// Physical source region placed by rigid transform: the original 3D loop, its
// stationing and elevations are untouched. Only the connecting roads are new.
export const VALLEY_FRAME=createRigidRegionFrame({x:-4500,z:-8000,rotationRad:Math.PI/2});
export const VALLEY_NATIVE=createNativeLoop(THREE,nativeValleyControls(),{id:'alpine-valley',startStationM:0});
export const VALLEY_NATIVE_EDGES=splitNativeLoop(VALLEY_NATIVE,VALLEY_FRAME,{gatewayBStationM:VALLEY_NATIVE.lengthM/2});
export const VALLEY_SIZE=3200;
export const VALLEY_EDGE_IDS=Object.freeze(VALLEY_NATIVE_EDGES.map(e=>e.id));
export const VALLEY_CONNECTOR_IDS=Object.freeze(['greenfell-valley-link','valley-link-to-a','valley-b-to-link']);
const map=([x,z])=>[260+(x+4500)/26,76+(z+8000)/26];
const ap=VALLEY_NATIVE_EDGES[0].sampleAt(0),bp=VALLEY_NATIVE_EDGES[1].sampleAt(0);
const fork={x:-3070,z:-6980,y:95};
const summit={x:646.8,z:-4448.4,y:415};
const node=(id,name,p,kind='junction')=>({id,name,kind,x:map([p.x,p.z])[0],y:map([p.x,p.z])[1],elevationMeters:p.y,worldPosition:[p.x,p.z]});
export const VALLEY_NODES=[node('alpine-valley-a','Alpine Valley • start/finish',ap,'start'),node('alpine-valley-b','Alpine Valley • north gate',bp),node('valley-junction','Alpine Valley approach',fork)];
function link({id,name,from,to,a,b,controls,atlasStart,atlasEnd,startGrade=0,endGrade=0}){
 const points=[[a.x,a.z],...controls,[b.x,b.z]];
 const c=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');c.arcLengthDivisions=4000;
 const L=c.getLength(),n=Math.ceil(L/3),path=c.getSpacedPoints(n).map(p=>[p.x,p.z]);
 const coords=path.map(([x,z])=>[x-a.x,z-a.z]);
 const mapped=path.filter((_,i)=>i%20===0||i===path.length-1).map(map);if(atlasStart)mapped[0]=atlasStart;if(atlasEnd)mapped[mapped.length-1]=atlasEnd;
 // zero-slope at both ends of a synthetic land road, maximum 1.5 times the
 // average gradient. This avoids an elevation step into the native loop.

 const R=Math.min(180,L*.18),g0=startGrade/100,g1=endGrade/100,gm=(b.y-a.y-.5*R*(g0+g1))/(L-R);
 const rise=d=>d<=R?g0*d+.5*(gm-g0)*d*d/R:d>=L-R?(b.y-a.y)-g1*(L-d)-.5*(gm-g1)*(L-d)**2/R:.5*R*(g0+gm)+(d-R)*gm;
 const count=Math.ceil(L/10),elevationProfile=Array.from({length:count+1},(_,i)=>{const d=L*i/count;return [d,i===count?b.y:a.y+rise(d)];});
 return {id,name,kind:'gpx-connector',from,to,lengthMeters:L,geometryPoints:coords,geometryPointSpacingMeters:3,geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,landscape:'Alpine Valley country approach',source:'Authored virtual connecting road; not recorded GPS.',mapPoints:mapped,elevationProfile,profileBaseMeters:a.y};
}
const nativeSegments=VALLEY_NATIVE_EDGES.map(e=>{const origin=e.sampleAt(0),pts=e.stationSamples.map(([m,x,y,z])=>[x,z]);return {id:e.id,name:'Alpine Valley',kind:'gpx-route',from:e.from,to:e.to,lengthMeters:e.lengthM,source:'Original virtual Alpine Valley 3D track',landscape:'Alpine Valley native landscape',nativeRouteSection:true,geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,geometryPoints:pts.map(([x,z])=>[x-origin.x,z-origin.z]),geometryPointSpacingMeters:1.5,mapPoints:pts.filter((_,i)=>i%16===0||i===pts.length-1).map(map),elevationProfile:e.stationSamples.map(([m,x,y,z])=>[m,y]),profileBaseMeters:origin.y,nativePoseAt:e.sampleAt,nativeGradeAt:e.gradeAt,nativeStationSamples:e.stationSamples};});
export const VALLEY_GRAPH_SEGMENTS=[...nativeSegments,
 link({id:'greenfell-valley-link',name:'Greenfell–Alpine Valley country road',from:'hill-summit',to:'valley-junction',a:summit,b:fork,atlasStart:[555,105],controls:[[650,-4500],[610,-4620],[470,-4770],[220,-4930],[-180,-5080],[-600,-5290],[-1100,-5570],[-1540,-5900],[-1910,-6260],[-2380,-6570],[-2820,-6780]]}),
 link({id:'valley-link-to-a',name:'Alpine Valley south access',from:'valley-junction',to:'alpine-valley-a',a:fork,b:ap,endGrade:VALLEY_NATIVE.gradeAt(0),controls:[[-3260,-7100],[-3520,-7160],[-3760,-7220],[-3980,-7340],[-4200,-7270],[-4350,-7360],[-4420,-7410],[-4460,-7436]]}),
 link({id:'valley-b-to-link',name:'Alpine Valley north access',from:'alpine-valley-b',to:'valley-junction',a:bp,b:fork,startGrade:VALLEY_NATIVE.gradeAt(VALLEY_NATIVE.lengthM/2),controls:[[-4460,-8347],[-4360,-8405],[-4210,-8550],[-3990,-8550],[-3800,-8210],[-3590,-7760],[-3350,-7440],[-3100,-7270],[-3020,-7100]]})];
// Separate branches in both directions. The normal Greenfell descent remains
// default; entering Alpine Valley is a user choice, not a redirected route.
export function addNativeValleyGraph(graph){
 graph.nodes.push(...VALLEY_NODES);graph.segments.push(...VALLEY_GRAPH_SEGMENTS);
 graph.startSegments['alpine-valley-a']=VALLEY_EDGE_IDS[0];graph.startSegments['alpine-valley-b']=VALLEY_EDGE_IDS[1];
 graph.junctions.push({id:'hill-summit',name:'Greenfell Summit',preserveOriginalGeometry:true,nativeDynamicJunction:true,branches:[{edge:'greenfell-descent',side:'left',label:'Descend Greenfell',default:true},{edge:'greenfell-valley-link',side:'right',label:'Alpine Valley'}],reverseBranches:[{edge:'greenfell-climb',side:'left',label:'Descend Greenfell',default:true},{edge:'greenfell-valley-link',side:'right',label:'Alpine Valley'}]},
 {id:'valley-junction',name:'Alpine Valley approach',nativeDynamicJunction:true,branches:[{edge:'valley-link-to-a',side:'left',label:'Alpine Valley start',default:true},{edge:'valley-b-to-link',side:'right',label:'Alpine Valley north'}],reverseBranches:[{edge:'greenfell-valley-link',side:'left',label:'Greenfell',default:true},{edge:'valley-b-to-link',side:'right',label:'Alpine Valley north'}]},
 {id:'alpine-valley-a',name:'Alpine Valley start',nativeDynamicJunction:true,branches:[{edge:VALLEY_EDGE_IDS[0],side:'left',label:'Continue Valley loop',default:true},{edge:'valley-link-to-a',side:'right',label:'Greenfell approach'}],reverseBranches:[{edge:VALLEY_EDGE_IDS[1],side:'left',label:'Continue Valley reverse',default:true},{edge:'valley-link-to-a',side:'right',label:'Greenfell approach'}]},
 {id:'alpine-valley-b',name:'Alpine Valley north',nativeDynamicJunction:true,branches:[{edge:VALLEY_EDGE_IDS[1],side:'left',label:'Continue Valley loop',default:true},{edge:'valley-b-to-link',side:'right',label:'Greenfell approach'}],reverseBranches:[{edge:VALLEY_EDGE_IDS[0],side:'left',label:'Continue Valley reverse',default:true},{edge:'valley-b-to-link',side:'right',label:'Greenfell approach'}]});
 return graph;
}
