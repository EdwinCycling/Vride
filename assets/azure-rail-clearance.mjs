// Exact emitted-pavement clearance at the supported Azure n0 fork.
// Retain the remaining rail/post sequence and every authored road/deck point.
export function azureShoreRailAllowed(edge,m,supportedBridge){
  return !(supportedBridge&&edge.id==='scenicloop-azure-0'&&m===24);
}
export function azureBridgeRailMidpoint(edge,m,side){
  return edge.azureSupportedBridge&&edge.id==='scenicloop-azure-water-bridge'&&m===36&&side===1?42:null;
}
