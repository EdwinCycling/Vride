// Private CPU fixture for the physically proven A connector. The production
// graph deliberately excludes it pending visual seam acceptance.
import {WORLD_MAP_GRAPH} from '../../assets/world-map-graph.js';
import {installAlbulaWorld} from '../../assets/albula-runtime/world-install.mjs';
const base={...WORLD_MAP_GRAPH,
 nodes:WORLD_MAP_GRAPH.nodes.filter(n=>!n.id.startsWith('albula-')),
 segments:WORLD_MAP_GRAPH.segments.filter(e=>!e.id.startsWith('albula-')),
 junctions:WORLD_MAP_GRAPH.junctions.filter(j=>!j.id.startsWith('albula-')),
 startSegments:Object.fromEntries(Object.entries(WORLD_MAP_GRAPH.startSegments).filter(([id])=>!id.startsWith('albula-')))};
export const HELD_ALBULA_A=installAlbulaWorld(base,{includeHeldConnector:true,includeHeldRail:true});
export const HELD_ALBULA_GRAPH=HELD_ALBULA_A.graph;
