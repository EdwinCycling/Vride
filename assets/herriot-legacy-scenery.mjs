import {herriotPadClearance} from './james-herriot-pads.mjs';
import {densitySlots} from './scenery-density.mjs';
import {HERRIOT_BOUNDS as BOUNDS} from './james-herriot-terrain.mjs';

// A legacy foliage instance is source-owned only where its complete envelope
// leaves the fixed 1940 pad and entrance clear. This is a source exclusion,
// never a bypass of the actual placement scene-probe guard.
export function legacyHerriotPlantBlocked(row,radius,pads){
 if(!pads?.length||!Number.isFinite(radius)||radius<0)return false;
 const [x,,z]=row,margin=radius+120;
 if(x<BOUNDS.minX-margin||x>BOUNDS.maxX+margin||z<BOUNDS.minZ-margin||z>BOUNDS.maxZ+margin)return false;
 return herriotPadClearance(x,z,radius,pads);
}

// Crown geometry is transformed with a possible 1.15 horizontal stretch and
// generic scale at most1.97. Keep draw/random order for every original row;
// only GPU slots for rejected plants are omitted.
export function legacyHerriotTreeSlots(group,crownRadius,pads){
 const keep=group.map(row=>!!row[4]||!legacyHerriotPlantBlocked(row,crownRadius*1.15*(Number.isFinite(row[3])?row[3]:1.97),pads));
 const count=keep.filter(Boolean).length,compact=densitySlots(count),slots=new Int32Array(group.length);let k=0;
 for(let i=0;i<group.length;i++)slots[i]=keep[i]?compact[k++]:-1;
 return {count,slots};
}

// Rotation of a rock can bring a vertical vertex into its horizontal extent.
// A full local 3-D radius is a conservative envelope for all rotations.
export function legacyGeometryRadius(geometry){
 const p=geometry?.attributes?.position;if(!p)return 0;let r=0;
 for(let i=0;i<p.count;i++)r=Math.max(r,Math.hypot(p.getX(i),p.getY(i),p.getZ(i)));
 return r;
}
