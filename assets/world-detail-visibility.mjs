// The WORLD high-detail patch is a separate scene child, not part of the base
// terrain group hidden while the existing Coral Passage reef owns the view.
// A generation ticket prevents a delayed worker response reviving old terrain.
export function createWorldDetailVisibility(cut,cutRadius,updateDistance){
 let suppressed=false,restorePending=false,generation=0;
 function hide(mesh){if(mesh)mesh.visible=false;cut.z=0;}
 function show(mesh,center){if(suppressed)return false;mesh.visible=true;cut.set(center.x,center.z,cutRadius);restorePending=false;return true;}
 return {
  ticket:()=>generation,
  canCommit:ticket=>!suppressed&&ticket===generation,
  setSuppressed(value,mesh){
   if(value&&!suppressed){generation++;restorePending=true;}
   suppressed=!!value;
   if(suppressed)hide(mesh);
  },
  update(mesh,center,x,z){
   if(suppressed){hide(mesh);return false;}
   if(restorePending){
    if(mesh&&center&&Math.hypot(x-center.x,z-center.z)<updateDistance)show(mesh,center);
    else hide(mesh);
   }else if(mesh&&center)mesh.visible=true;
   return true;
  },
  show
 };
}
