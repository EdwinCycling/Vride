// Exact native .19 witness, source-owned coarse cell beside the Flanders fine north rim.
// This is a query-only owner: the original parent mesh is still mounted unchanged.
// A moving detail patch cannot take this cell without intersecting the adjacent
// Flanders fine field, which suppresses that patch. Do not globalize this override.
const COL=557,ROW=489,EPS=.01;
export function createFlandersNorthCoarseOwner({field,coarseGrid,coarseHeightAt}){
 const {x0:gx,z0:gz,step,nx,nz}=coarseGrid??{},h=field?.hole;
 if(!h||typeof coarseHeightAt!=='function'||Math.abs(step-65.21739130434783)>.001||nx<=COL||nz<=ROW)return null;
 const x0=gx+COL*step,x1=x0+step,z0=gz+ROW*step,z1=z0+step;
 if(Math.abs(x0-9326.0869565)>.001||Math.abs(x1-9391.3043478)>.001||Math.abs(z0-4891.3043478)>.001||Math.abs(z1-4956.5217391)>.001||Math.abs(h.z0-z1)>.001||h.minZ!==ROW+1||COL<h.minX||COL>=h.maxX)return null;
 // Three actual rendered triangle vertices from the read-only browser rays.
 // The fourth corner stays entirely owned by the original runtime base sampler.
 const observed=[[x0,z1,76.50083923339844],[x1,z1,63.05943298339844],[x1,z0,56.82958221435547]];
 if(!observed.every(([x,z,y])=>Number.isFinite(coarseHeightAt(x,z))&&Math.abs(coarseHeightAt(x,z)-y)<EPS))return null;
 const x=9338.085301133076,edge=coarseHeightAt(x,z1),fine=field.heightAt(x,z1),inward=field.heightAt(x,z1+1);
 if(![edge,fine,inward].every(Number.isFinite)||Math.abs(edge-fine)>EPS||Math.abs(fine-inward-.24)>.08)return null;
 return {x0,x1,z0,z1,col:COL,row:ROW,source:'native .19 north coarse physical owner',heightAt(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||x<x0||x>=x1||z<z0||z>=z1)return null;
  return coarseHeightAt(x,z);
 }};
}
