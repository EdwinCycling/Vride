# Herriot encounter bird poses

The standard four bird IDs and their resting manifest footprints/costs are unchanged.
Only an explicitly articulated encounter instance has animated shoulders, wrists and trailing feet:

```js
const bird = await kit.make('lapwing', { lod: 'near', seed: encounter.id, articulated: true });
bird.userData.update(0, 0, 'perch');
// Transform bird.position and heading only on a measured, reserved path.
// t is seconds since release; keep this clock continuous through the transition.
bird.userData.update(t, 0, t < 0.7 ? 'takeoff' : 'flight');
```

Perch/rest folds; takeoff spreads over 0.7 s; flight follows a seeded wingbeat;
glide holds outstretched wings. Choose glide on a nearly level wingbeat to avoid a pose cut.
When already airborne on entry, start in flight. Forward is local +Z, ground reference is feet.
Match seed and elapsed time on LOD swaps. Changing yaw/position, scheduling,
clearance, speed and per-mode restrictions are the caller's job; do not call
kit.follow *after* applying a pose: it sets the ordinary walk/rest animation.
Reserve the whole swept span (conservative horizontal radius **0.60 m** around
the trajectory) and do not reuse the resting manifest footprint as an air corridor.
Never spawn a reactive encounter in peloton mode. Prefer lapwing on an open wall or
pasture edge, curlew for a broad moor flypast; grouse should normally flush from ground.
Near: seven material-sharing draws, <=2700 triangles. Far: seven draws, <=340
triangles, two outer feather masses per wing; cull outside the encounter distance.
Use a small concurrent actor cap. No additional downloads per actor or per-frame geometry.
