// ONLY the measured, road/rail-clear summit border proven in the native 18/18
// tile view. The raw survey packs remain untouched. Both tiles are verified
// before either can use the canonical 5m border, independent of residency.
export const ALBULA_SUMMIT_EDGE=Object.freeze({
 west:'2782_1163',east:'2783_1163',x:3000,z:4000,step:5,
 sourceHashes:Object.freeze({'2782_1163':'36724eeb95d0632bd4c6ef7d35322ecc35790e97dc787e3442ee40adddd4e194','2783_1163':'eb8dfe95a08fd5324abe2420d005e7219448e521d76e509703e3e4fe52008529'})
});
export const albulaSummitEdgeSide=id=>id===ALBULA_SUMMIT_EDGE.west?'east':id===ALBULA_SUMMIT_EDGE.east?'west':null;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function sha256(bytes){return hex(await globalThis.crypto.subtle.digest('SHA-256',bytes));}
export async function verifyAlbulaSummitEdge(read,{clear,digest=sha256}={}){
 try{
  if(typeof clear!=='function'||!clear(ALBULA_SUMMIT_EDGE))return null;
  const west=await read(ALBULA_SUMMIT_EDGE.west),east=await read(ALBULA_SUMMIT_EDGE.east);
  if(!(west instanceof ArrayBuffer)||!(east instanceof ArrayBuffer)||west.byteLength!==80802||east.byteLength!==80802||await digest(west)!==ALBULA_SUMMIT_EDGE.sourceHashes[ALBULA_SUMMIT_EDGE.west]||await digest(east)!==ALBULA_SUMMIT_EDGE.sourceHashes[ALBULA_SUMMIT_EDGE.east])return null;
  const a=new DataView(west),b=new DataView(east),at=(v,i,j)=>v.getUint16((j*201+i)*2,true),dm=[];
  // The only raw discrepancy is at the north corner: east 2843.2m is also
  // the measured value of the next north-east tile. No averaging/new height.
  for(let j=0;j<=200;j++){
   const h=at(b,0,j),diff=at(a,200,j)-h;
   if(!Number.isFinite(h)||diff!==(j===0?-3:0))return null;dm.push(h);
  }
  const normals=[];
  for(let j=0;j<=200;j++){
   const lo=Math.max(0,j-1),hi=Math.min(200,j+1),dx=(at(b,1,j)-at(a,199,j))/100,dz=(dm[hi]-dm[lo])/(50*(hi-lo)),length=Math.hypot(dx,1,dz);
   normals.push(-dx/length,1/length,-dz/length);
  }
  return {canonicalDm:Object.freeze(dm),canonicalNormals:Object.freeze(normals),sourceHashes:ALBULA_SUMMIT_EDGE.sourceHashes};
 }catch{return null;}
}
export async function albulaSummitEdgeForTile(verified,id,buffer,{stride,gridStep,digest=sha256}={}){
 const side=albulaSummitEdgeSide(id);if(!verified||!side||![1,2,4].includes(stride)||gridStep!==5||!(buffer instanceof ArrayBuffer))return null;
 try{return await digest(buffer)===verified.sourceHashes[id]?{side,canonicalDm:verified.canonicalDm,canonicalNormals:verified.canonicalNormals}:null;}catch{return null;}
}
