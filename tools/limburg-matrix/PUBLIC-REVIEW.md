# Amstel Gold Race — public package review

Candidate for integration review. No deployment, version change or push was made.

## Runtime scope

The ordinary picker loads the Limburg matrix on hosted and local installations.
It contains 103 entries, each with a forward and virtual reverse direction.
The full course is 130.885 km. The last Cauberg ends around 129.28 km and
the finish follows approximately 1.6 km later on the Rijksweg.

The exact 34 Limburg files allowed into the build are enumerated in
`tools/limburg-matrix/public-assets.cjs`. Its projection removes source
alignment and review metadata from the public matrix and scene manifest.
The original tracked source and private QA remain available in the repository.
The shared files changed for integration are `ride.html`,
`assets/route-library.mjs`, `assets/route-library-data.mjs`,
`tools/build-netlify.cjs`, and the listed Limburg runtime files.
The central Vride scenery libraries remain the object owners.

The build excludes all other Limburg files, standalone 19 km scene data,
private terrain/source audits, native harnesses, local screenshots and
`.vride-local`. Other existing application assets follow the existing build
rules. No account data is part of the Limburg package.

## Sources and attribution

OSM-derived data is attributed to OpenStreetMap contributors under ODbL.
The public scene and route files are available alongside the notice. The
source offer and database scope should be reviewed before publication.
AHN, Geobasis NRW and Copernicus are credited in the notice. The Copernicus
credit includes source rights and a liability statement. The original terrain fetcher uses the NRW WCS NW DGM service, coverage `nw_dgm`. Its live capabilities identify Datenlizenz Deutschland – Zero 2.0. The public notice links the derived downloadable data and distinguishes the other source terms. See SOURCE-LICENSING.md for evidence and the exact allowlist.

References

- https://www.openstreetmap.org/copyright
- https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
- https://www.ahn.nl/dataroom
- https://www.govdata.de/dl-de/zero-2-0
- https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM

The course contains designed connections and crossings. The prior scene
records a maximum roadbed adjustment of 22.97 m. The matrix adapter adds
local height corrections of up to 3 m and 0.65 m. Reverse rides do not
establish real-world traffic access. Limburg is an independent simulated
route owner and is not connected to the World Map graph.

## Duration and selection

Public package verification compares all 206 directional records with the
source. Standard estimates give approximately 318 minutes for the full
course, 64–67 minutes for each of the five stages, 151/172 minutes for the
halves, and 50/72/89/109 minutes for the four finish rides. These are model
estimates and vary with rider settings. The matrix has no dedicated timed
trial entries or verified timed-trial records. Do not label it as a timed
trial without implementing and verifying the timed flow.

## Visual review

The native witness at dc6ae994 showed a working road and a visible Cauberg
HUD, with moving p95 16.8–17.3 ms at sampled stations. The witness used
a mock trainer and station jumps. Its output did not record the graphics
detail setting, so 100% detail is unverified. The screenshot showed dark,
repetitive facades and weak pavement definition.

The scoped polish adds lighter regional facade and roof palettes, window
lintels, corrected pavement threshold handling and measured planted
frontages. No road or terrain coordinates were changed. The CPU planner
reports 287 flower groups and, within 65 m of the finish, 24 barriers,
one photographer and one inflatable. These counts do not establish visual
quality. Pavements are designed beside mapped buildings and are not BGT
survey claims. Visual polish and performance at 100% require one authorized
native check. Prefer the already witnessed rideable core for a quick
integration if that slot is unavailable.

## Verification

Run the public build with `node tools/build-netlify.cjs`, then
`node tools/limburg-matrix/verify-public.mjs --placements`.
Run the focused matrix, host, UI and streetscape tests under
`tools/limburg-matrix`. The public verification exercises built forward
and reverse loaders and compares route identities and distances.
The public build creates only local output. No push or version bump was made.

## Native 100 percent witness

The local-only harness is .vride-local/native-limburg-100-witness.mjs.
Its default invocation performs a CPU/HTTP preflight without starting Chrome.
After an exclusive GPU GO, run it once with --run from this worktree.
It serves the built public package, uses an isolated profile and a mock
trainer, records actual graphicsDetail and graphicsAutoDetail, and captures
Cauberg and finish/cooldown screenshots. It has a 275-second watchdog.
The harness and its screenshots remain outside the public build.
