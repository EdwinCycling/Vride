import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const k=createHerriot();let costs={};for(const id of ['vet','farmer','farmwife','resident','shopkeeper','visitor'])for(const lod of ['near','far'])for(let i=0;i<4;i++){const o=await k.make(id,{lod,variant:i,articulated:true});let d=0,t=0;o.traverse(v=>{if(v.isMesh){d++;t+=v.geometry.index.count/3}});costs[lod]??={draws:0,triangles:0};costs[lod].draws=Math.max(costs[lod].draws,d);costs[lod].triangles=Math.max(costs[lod].triangles,t)}
console.log(costs);await k.dispose();
