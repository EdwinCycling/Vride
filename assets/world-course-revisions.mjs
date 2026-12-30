import {HILL_GATE_PUBLIC_REVISION} from './hill-gate-graph-provider.mjs?v=2';
import {PINE_TRAILHEAD_PUBLIC_REVISION} from './pine-trailhead-roundabout.mjs?v=1';
import {windyBayWorldRevision} from './windy-bay-mode.mjs?v=1';
// Revisions describe exact prepared WORLD graph topology, never a cache or display version.
export const WORLD_CATALOGUE_PUBLIC_REVISION=[windyBayWorldRevision(HILL_GATE_PUBLIC_REVISION),PINE_TRAILHEAD_PUBLIC_REVISION].filter(Boolean).join('+')||null;
