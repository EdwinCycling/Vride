// Scope spatial partitioning to large, coarse, unregistered vegetation models.
// Near/registered trees keep the original cells and layer ownership.
export function nativeFallbackCellKey(x,z,{stride,registered,count,cellSize=500}){
  if(stride===1)return Math.floor(x/100)+','+Math.floor(z/100);
  if(stride>1&&registered===false&&count>=1000){
    if(cellSize!==250&&cellSize!==500)throw RangeError('native fallback cell');
    return Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
  }
  return 'tile';
}
