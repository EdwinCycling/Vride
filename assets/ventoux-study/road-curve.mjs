// The imported points are spaced by distance along the road. Arc-length
// sampling keeps the visible carriageway, its elevation and the rider aligned.
export function createVentouxRoadCurve(T,edge){
  const curve=new T.CatmullRomCurve3(edge.points.map(([x,z])=>new T.Vector3(x,0,z)),false,'centripetal');
  curve.arcLengthDivisions=Math.max(200,edge.points.length*2);
  curve.updateArcLengths();
  return curve;
}
