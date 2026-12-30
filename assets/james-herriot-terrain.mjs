// Authored Yorkshire-inspired relief in virtual world metres. No survey data.
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (a,b,x) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bell = x => Math.exp(-x*x);
const hill = (x,z,cx,cz,r,amplitude) => amplitude*Math.exp(-((x-cx)**2+(z-cz)**2)/(r*r));
const hash=(x,z)=>{let n=Math.imul(x,0x632be5ab)^Math.imul(z,0x85157af5);n=Math.imul(n^(n>>>16),0x7feb352d);return ((n^(n>>>15))>>>0)/4294967296;};
function valueNoise(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
 const a=hash(i,j)*(1-u)+hash(i+1,j)*u,b=hash(i,j+1)*(1-u)+hash(i+1,j+1)*u;
 return a*(1-v)+b*v;
}
export const HERRIOT_OFFSET_X=-1800;
export const HERRIOT_BOUNDS=Object.freeze({minX:-18000,maxX:-13700,minZ:-16400,maxZ:-12200});
// Earthworks are needed around the selected dale, including neighbouring roads.
// Keep complete segments so the support builder never spans a clipped segment.
export function herriotRoadSupportSamples(samples,itinerary){
  if(!itinerary?.legs?.some(leg=>leg.edgeId?.startsWith('herriot-')))return samples;
  const b=HERRIOT_BOUNDS,margin=2200,ids=new Set(itinerary.legs.map(leg=>leg.edgeId));
  for(const p of samples)if(p.x>=b.minX-margin&&p.x<=b.maxX+margin&&p.z>=b.minZ-margin&&p.z<=b.maxZ+margin)ids.add(p.segmentId);
  return samples.filter(p=>ids.has(p.segmentId));
}
// Local coordinates follow the main dale, with a second valley and upland ridges.
export function herriotRelief(x,z) {
 x-=HERRIOT_OFFSET_X;
 const u=x+14300,v=z+14300;
 const dale=240*Math.sin(u/720)+75*Math.sin(u/310);
 const side=v-dale;
 const branch= u+420+0.52*v;
 const hills=155*(1-bell(side/490))*(.78+.22*Math.cos(u/530))
   +75*bell((u-650)/570)*bell((v+580)/720)
   +90*bell((u+650)/650)*bell((v-620)/520);
 const tributary=52*bell(branch/260)*smooth(220,700,Math.abs(side));
 const texture=4*Math.sin(u/125+v/180)*Math.cos(v/160)
   +1.4*Math.sin(u/58-v/92);
 // Broken limestone shelves on the dale sides and smaller glacial hummocks.
 // The ledges fade along the valley rather than forming continuous terraces.
 const scarOffset=side+18*(valueNoise(u/115,2.7)-.5);
 const northScar=15*(smooth(245,264,scarOffset)-smooth(315,410,scarOffset))*bell((u+280)/540);
 const southScar=11*(smooth(205,224,-scarOffset)-smooth(290,380,-scarOffset))*bell((u-430)/460);
 const hummocks=(valueNoise(u/73,v/59)-.5)*3.2+(valueNoise(u/29+7,v/34)-.5)*1.1;
 const passes=hill(x,z,-14950,-14700,280,190)
   +hill(x,z,-15700,-15000,330,145)
   +hill(x,z,-13600,-15850,340,95)
   +hill(x,z,-12900,-14050,300,110);
 return 105+0.012*u+hills-tributary+texture+passes+northScar+southScar+hummocks;
}
export function shapeHerriotRegion(x,z,original) {
 const b=HERRIOT_BOUNDS;
 const edge=Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);
 if(edge<=0)return original;
 const weight=smooth(0,420,edge);
 return original+(herriotRelief(x,z)-original)*weight;
}

// Keep the fine terrain below the riding surface where level building lots
// meet a road. Blend the cut into the verge over several metres.
export function shapeHerriotRoadHeight(x,z,height,nearest,samples){
 const n=nearest(x,z,12);if(!n)return height;
 const road=samples[n.i];if(!road?.segmentId?.startsWith("herriot-"))return height;
 const half=(road.roadWidthMeters??6.5)/2;
 const weight=1-smooth(half+.05,half+2.5,n.d);
 return height-Math.max(0,height-(n.y-.35))*weight;
}
