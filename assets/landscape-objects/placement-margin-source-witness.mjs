// QA-only capture of actual shared-library physical geometry and instance
// transforms. The component identity comes from the source planner. This
// doesn't reconstruct terrain support or certify other nearby source families.
export async function makeRegionalMarginComponentRecord(T,component,digestGeometry){
 const {componentId,ownerId,part,geometry,matrix}=component;
 if(!componentId||!ownerId||!part||!geometry?.attributes?.position||!Array.isArray(matrix)||matrix.length!==16||!matrix.every(Number.isFinite))throw Error('Missing margin component source');
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 const b=geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().fromArray(matrix));
 const shapeDigest=await digestGeometry({positions:geometry.attributes.position.array,indices:geometry.index?.array??null});
 // These legacy regional margin components are checked by scene obstacle
 // bounds, not pre-reserved as ObjectIndex footprints. Do not silently add
 // a different wider policy reservation merely because the owner is known.
 return {ownerId:componentId,sourceOwnerId:ownerId,part,shapeDigest,matrix:[...matrix],
  bounds:{minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z},
  obstacleBounds:{minY:b.min.y,maxY:b.max.y},reservationMode:'geometry-obstacle-only',reservations:[]};
}
