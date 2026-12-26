import {HUEZ_FAR_RELATIVE_TERRAIN_SOURCE as source} from './simulated-huez-far-relative-terrain-source.mjs?v=1';
import {huezFarRelativeSourceAt,huezFarRelativeProtectedRect,huezFarSourceFit,HUEZ_FAR_LOCAL_BOUNDS} from './simulated-huez-far-relative-source.mjs?v=1';
import {planConnectedRelativeTerrain,mountConnectedRelativeTerrain} from './simulated-connected-relative-terrain.mjs?v=1';

// Independent static region allowance; never reduce the established Glandon
// detail tier and never change terrain density during camera motion.
export function huezFarTerrainBudget(detail){const n=Math.max(0,Math.min(100,Number(detail)||0));
 return n<15?{fineTarget:40,maxCells:180,maxVertices:4000,maxTriangles:5000,margin:180,fadeStart:135,amplitude:5}:n<45?{fineTarget:32,maxCells:400,maxVertices:9000,maxTriangles:12000,margin:250,fadeStart:185,amplitude:7}:n<75?{fineTarget:22,maxCells:750,maxVertices:18000,maxTriangles:28000,margin:420,fadeStart:310,amplitude:9}:n<90?{fineTarget:16,maxCells:1450,maxVertices:40000,maxTriangles:50000,margin:600,fadeStart:450,amplitude:12}:{fineTarget:14,maxCells:1800,maxVertices:60000,maxTriangles:80000,margin:650,fadeStart:500,amplitude:12};}
const adapter={origin:source.originEPSG2154,regions:[HUEZ_FAR_LOCAL_BOUNDS],sourceAt:huezFarRelativeSourceAt,protectedRect:huezFarRelativeProtectedRect,budgetFor:huezFarTerrainBudget};

export function planSimulatedHuezFarRelativeTerrain(args){
 if(!huezFarSourceFit(args.origin,args.points,huezFarTerrainBudget(args.detail??75).margin))return null;
 return planConnectedRelativeTerrain(adapter,args);
}
export function mountSimulatedHuezFarRelativeTerrain(THREE,terrain,material,base,plan){return mountConnectedRelativeTerrain(THREE,terrain,material,base,plan,'Huez');}

// Existing Glandon plan (full or pilot fallback) remains the first owner.
// Fail closed on any shared parent cell; cannot hide an overlapping surface.
export function combineRelativeTerrainPlans(glandon,huez){
 if(!glandon)return huez?{plans:[huez],glandon:null,huez,contains:(i,j)=>huez.contains(i,j),heightAt:(x,z)=>huez.heightAt(x,z)}:null;
 if(huez){const sameGrid=['x0','z0','step','nx','nz'].every(k=>glandon.grid[k]===huez.grid[k]);
  if(!sameGrid||[...huez.cells.values()].some(c=>glandon.contains(c.i,c.j)))huez=null;
 }
 return {plans:huez?[glandon,huez]:[glandon],glandon,huez,contains:(i,j)=>glandon.contains(i,j)||(huez?.contains(i,j)??false),heightAt:(x,z)=>glandon.heightAt(x,z)??huez?.heightAt(x,z)??null};
}
