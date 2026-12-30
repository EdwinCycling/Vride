// Physical source edge, not the selected route name or direction. The access
// is a contemporary transition and is intentionally not part of the 1940 district.
export function isHistoricHerriotEdge(id){
  return typeof id==='string'&&id.startsWith('herriot-')&&id!=='herriot-access';
}
