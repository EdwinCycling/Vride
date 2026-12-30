// Water cuts refine the *same* continuous Pine terrain source. This helper
// deliberately owns no meshes; a future fine-grid owner must sample it once.
import {pineBend} from './pine-stream.js?v=3';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function createPineTerrainLedWaterField(naturalGround,pond,bridges=[]){
 if(typeof naturalGround!=='function')throw TypeError('Pine natural ground sampler required');
 let basin=null;
 if(pond){
  const center=naturalGround(pond.x,pond.z),rim=Array.from({length:32},(_,i)=>{
   const a=2*Math.PI*i/32,along=pond.radiusAlongMeters*Math.cos(a),across=pond.radiusAcrossMeters*Math.sin(a);
   return naturalGround(pond.x+pond.tx*along+pond.nx*across,pond.z+pond.tz*along+pond.nz*across);
  });
  const minRim=Math.min(...rim),floor=Math.min(center-pond.basinDepthMeters,minRim-pond.waterDepthMeters-.75);
  basin={floor,water:floor+pond.waterDepthMeters,rim:floor+pond.waterDepthMeters+1.4,naturalCenter:center,minRim};
 }
 function height(x,z,naturalOverride){
  let h=Number.isFinite(naturalOverride)?naturalOverride:naturalGround(x,z);
  if(pond&&basin){
   const dx=x-pond.x,dz=z-pond.z,r=Math.hypot((dx*pond.tx+dz*pond.tz)/pond.radiusAlongMeters,(dx*pond.nx+dz*pond.nz)/pond.radiusAcrossMeters);
   if(r<1.2){
    const target=basin.floor+(basin.rim-basin.floor)*smooth(.55,.96,r);
    h+=(target-h)*(1-smooth(.83,1.2,r));
   }
  }
  for(const b of bridges){
   const dx=x-b.x,dz=z-b.z,along=dx*b.tx+dz*b.tz,across=-dx*b.tz+dz*b.tx,span=b.streamWidthMeters*.5;
   if(Math.abs(across)>span+4||Math.abs(along)>b.deckLengthMeters)continue;
   const center=pineBend(Math.max(-1,Math.min(1,across/span))),channel=Math.abs(along-center),half=b.deckLengthMeters*.5;
   const cut=(1-smooth(.45,Math.max(.7,half-.65),channel))*(1-smooth(span*.83,span+4,Math.abs(across)));
   const floor=b.roadY-b.waterDropMeters-b.channelDepthMeters;
   h+=(Math.min(h,floor)-h)*cut;
  }
  return h;
 }
 return {height,basin};
}