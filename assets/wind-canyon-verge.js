// A short, irregular visual shoulder. The playable road and its height are unchanged.
export function windCanyonVergeWidth(id,x,z,groundGap,requested){
 if(id!=='windy-canyon')return requested;
 if(!Number.isFinite(groundGap)||groundGap>.78||groundGap<-.60)return 0;
 const width=1.68+.31*Math.sin(x*.071+z*.038)+.19*Math.sin(x*.122-z*.143);
 return Math.min(requested,width);
}
