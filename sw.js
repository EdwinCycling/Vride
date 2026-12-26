const CACHE = 'icsa-shell-v362';
const SHELL = [
  '/assets/route-landscape-rating.mjs', '/assets/scenic-world-itineraries.mjs', '/assets/scenic-world-itineraries.mjs?v=2', '/assets/simulated-route-catalogue.mjs', '/assets/simulated-continuations.mjs?v=1', '/assets/simulated-routes.mjs?v=9', '/assets/simulated-routes.mjs?v=10', '/assets/simulated-routes.mjs?v=11', '/assets/simulated-routes/climbs.json', '/assets/simulated-loop.mjs?v=1', '/assets/simulated-climb-gates.mjs?v=1', '/assets/simulated-road-structures.mjs?v=6', '/assets/simulated-road-structures.mjs?v=7', '/assets/simulated-road-structures.mjs?v=8', '/assets/simulated-road-structures.mjs?v=9', '/assets/simulated-road-structures.mjs?v=10', '/assets/simulated-france-tunnels.mjs?v=1', '/assets/simulated-france-tunnel-source.mjs?v=1', '/assets/simulated-grandmaison-water.mjs?v=1', '/assets/simulated-grandmaison-water.mjs?v=2', '/assets/simulated-grandmaison-water-source.mjs?v=1', '/assets/simulated-glandon-relative-terrain.mjs?v=1', '/assets/simulated-glandon-relative-terrain-source.mjs?v=1', '/assets/simulated-glandon-full-relative-terrain.mjs?v=1', '/assets/simulated-glandon-full-relative-terrain.mjs?v=2', '/assets/simulated-connected-relative-terrain.mjs?v=1', '/assets/simulated-huez-far-relative-terrain.mjs?v=1', '/assets/simulated-huez-far-relative-source.mjs?v=1', '/assets/simulated-huez-far-relative-terrain-source.mjs?v=1', '/assets/simulated-glandon-full-relative-terrain-source.mjs?v=1', '/assets/simulated-bridge-rails.mjs?v=1', '/assets/simulated-cut-wall-normals.mjs?v=1',
  '/assets/simulated-pordoi.mjs?v=1', '/assets/simulated-pordoi-source.mjs?v=1', '/assets/beta-route-packages/sellaronda/pordoi-scenery.mjs',
  '/assets/simulated-terrain-cut.mjs?v=2', '/assets/simulated-sella-retain-ground.mjs?v=1', '/assets/simulated-sella-retain-ground.mjs?v=2',
  '/assets/simulated-sella-valley.mjs?v=4', '/assets/simulated-sella-spruce-pilot.mjs?v=1', '/assets/simulated-sella-spruce-pilot-source.mjs?v=1', '/assets/simulated-sella-colfosco-facade.mjs?v=2', '/assets/simulated-sella-valley-source.mjs?v=1', '/assets/simulated-sella-valley-fit.mjs?v=1', '/assets/simulated-sella-conifer.mjs?v=1', '/assets/simulated-scenery.mjs?v=2', '/assets/simulated-scenery.mjs?v=3', '/assets/simulated-france-forest.mjs?v=1', '/assets/simulated-france-forest-source.mjs?v=1',
  '/assets/simulated-coast-harbour.mjs?v=1', '/assets/simulated-coast-harbour-source.mjs?v=1', '/assets/simulated-coast-water.mjs?v=1', '/assets/simulated-coast-water-source.mjs?v=1', '/assets/simulated-dune-context.mjs?v=1', '/assets/simulated-dune-source.mjs?v=1', '/assets/simulated-dune-relief.mjs?v=1', '/assets/simulated-dune-relief-source.mjs?v=1',
  '/assets/simulated-telegraphe-rain.mjs?v=1', '/assets/simulated-croix-monument.mjs?v=1', '/assets/simulated-huez-scenery.mjs?v=1', '/assets/simulated-huez-source.mjs?v=1', '/assets/beta-route-packages/france/scene/huez-church.mjs', '/assets/beta-route-packages/france/scene/huez-dutch-crowd.mjs', '/assets/beta-route-packages/france/sella/sella-roof-facets.mjs', '/assets/beta-route-packages/france/croix/summit-monument.mjs', '/assets/ride-bird-batching.js',
  '/assets/ride-weather.mjs', '/assets/ride-weather-effects.mjs', '/assets/ride-render-guard.mjs',
  '/assets/ride-hud-layout.css?v=12', '/assets/ride-hud-layout.js?v=6',
  '/assets/ride-time.js?v=3', '/assets/ride-time-scene.js?v=6',
  '/assets/ride-climb-detail.js?v=6', '/assets/climb-telemetry.mjs?v=3',
  '/assets/route-library.mjs?v=14', '/assets/route-library.mjs?v=16', '/assets/route-library-data.mjs?v=7',
  '/assets/simulated-routes.mjs?v=3', '/i18n.js?v=29', '/locales.json?v=36',
  '/assets/ride-surface.js?v=12', '/assets/world-cut-banks.js?v=5',
  '/assets/pine-pond-placement.mjs?v=1',
  '/assets/world-road-contact-audit.mjs?v=1',
  '/assets/flanders-corridor-terrain.mjs?v=2',
  '/assets/regional-woodland.mjs?v=2',
  '/assets/world-junctions.js?v=5', '/assets/ride-surface.js?v=11', '/assets/world-route-geometry.js?v=22', '/assets/world-roadbed.js?v=4',
  '/assets/native-valley-terrain.mjs?v=2', '/assets/native-leckhampton-terrain.mjs?v=2', '/assets/native-junction-roadbed.mjs',
  '/assets/regional-woodland.mjs?v=1',
  '/assets/analysis-calendar-week.mjs', '/assets/analysis-ride-comparison.mjs', '/assets/training-insights-monthly.mjs',
  '/assets/beta-route-preview.mjs',
  '/assets/route-scenery-clearance.js?v=2',
  '/assets/world-circuits.js?v=35', '/assets/world-circuits.js?v=36', '/assets/hill-junction-trajectory.mjs', '/assets/ride-surface.js?v=8', '/assets/ride-surface.js?v=10', '/assets/world-route-runtime.js?v=25',
  '/assets/dry-regional-scenery.js?v=3',
  '/assets/stelvio-road-support.js?v=12', '/assets/stelvio-road-support.js?v=13',
  '/assets/stelvio-shoulder-terrain.mjs?v=1',
  '/assets/stelvio-limestone.mjs?v=1',
  '/assets/world-terrain-smoothing.mjs?v=1',
  '/assets/alpine-woodland.mjs?v=1',
  '/assets/world-circuits.js?v=32', '/assets/world-circuits.js?v=33', '/assets/world-lap-plan.mjs?v=3',
  '/assets/analysis-ride-insights.css?v=1', '/assets/analysis-parity-model.mjs', '/assets/analysis-parity-view.mjs', '/assets/analysis-parity.css?v=1', '/assets/analysis-power-profile-loader.mjs', '/assets/analysis-ride-insights.mjs?v=1', '/assets/analysis-ride-insights-model.mjs',
  '/assets/tuscan-gateway-escarpment.mjs?v=1',
  '/assets/tuscan-gateway-plantings.mjs?v=1', '/assets/tuscan-scree.mjs?v=1', '/assets/tuscan-cliff-shading.mjs?v=1',
  '/assets/borderlands-field-margins.mjs?v=1',
  '/assets/borderlands-window.mjs?v=1',
  '/assets/coastal-habitat.mjs?v=1', '/assets/coastal-ground.mjs?v=1', '/assets/coastal-relief.mjs?v=1',
  '/assets/borderlands-roof.mjs?v=1',
  '/assets/wind-junction-trajectory.mjs', '/assets/bay-pienza-reroute.mjs', '/assets/bay-pienza-landscape.mjs',
  '/assets/landing-vride.css?v=2',
  '/assets/landing-screens/analysis-dashboard.webp', '/assets/landing-screens/analysis-trends.webp',
  '/assets/landing-screens/training-overview.webp', '/assets/landing-screens/training-performance.webp',
  '/assets/companion-pair-url.mjs', '/assets/vendor/qrcode/qr-code.mjs',
  '/assets/analysis-skc.css?v=1', '/assets/analysis-skc-view.mjs?v=2', '/assets/analysis-skc-model.mjs',
  '/assets/strava-enrichment-columns.mjs', '/assets/strava-ride-enrichment-ui.mjs', '/assets/strava-selected-details.mjs?v=2', '/assets/strava-detail-consent.mjs', '/assets/strava-station-weather-client.mjs', '/assets/strava-station-weather-worker.mjs?v=1',
  '/assets/strava-live-details.mjs?v=1', '/assets/history-strava-geo-policy.mjs', '/assets/analytics-efforts.mjs?v=1',
  '/assets/explore-hub.mjs?v=7', '/assets/explore-private-map.css?v=5',
  '/assets/strava-map-feed.mjs?v=2', '/assets/strava-map-geometry.mjs', '/assets/strava-ride-map.mjs',
  '/assets/strava-sync.mjs?v=11', '/assets/strava-auto-sync.mjs?v=6',
  '/assets/route-eta.mjs?v=1', '/assets/route-library.mjs?v=15', '/assets/route-library-data.mjs?v=6', '/assets/gardena/road-spline.mjs?v=2',
  '/assets/route-library-marmotte.json?v=1', '/assets/route-library.css?v=8',
  '/assets/world-regional-ridges.js?v=1',
  '/assets/ride-regional-sets.js?v=4', '/assets/ride-time.js?v=2', '/assets/ride-time-scene.js?v=5', '/assets/sahara-dunes.js', '/assets/wind-canyon-verge.js', '/assets/wind-canyon-bedding.js?v=1', '/assets/wind-canyon-rock-shading.js?v=1', '/assets/stelvio-rock-relief.js', '/assets/alpine-valley-relief.js?v=1', '/assets/native-loop-region.mjs', '/assets/native-valley-terrain.mjs', '/assets/native-valley-world.mjs', '/assets/native-valley-signs.mjs', '/assets/leckhampton-native-road.mjs', '/assets/native-leckhampton-source.mjs', '/assets/native-leckhampton-world.mjs', '/assets/native-leckhampton-correction.mjs', '/assets/native-leckhampton-terrain.mjs', '/assets/flanders-corridor-terrain.mjs', '/assets/native-leckhampton-scenery.mjs', '/assets/leckhampton.js?v=3', '/assets/leckhampton_osm.js?v=3', '/assets/stelvio-snow.js?v=2', '/assets/ride-rock-projection.js?v=5', '/assets/leuven-landmarks.js?v=2',
  '/assets/leuven-house-design.js?v=1',
  '/assets/leuven-distant-skirts.js?v=2',
  '/assets/leuven-neighborhood.js?v=7', '/assets/leuven-streets/klokgevel-Lite.glb', '/assets/leuven-streets/wegwijzer-Lite.glb',
  '/assets/leuven-streets/lantaarn-Lite.glb', '/assets/leuven-streets/bank-Lite.glb',
  '/assets/leuven-streets/laadpoort-Lite.glb', '/assets/leuven-streets/zaagtand-Lite.glb',
  '/assets/leuven-streets/dwerggeit.glb', '/assets/leuven-streets/konijn-wildkleur.glb',
  '/assets/pine-stream.js?v=3', '/assets/world-cut-banks.js?v=4',
  '/assets/ride-race-steer-ui.js?v=1', '/assets/ride-race-steer-ui.css?v=1',
  '/assets/mountain-pass.js?v=1', '/assets/stelvio-guardrail.mjs?v=1', '/assets/mountain-pass-plan.js', '/assets/mountain-pass-art.js', '/assets/oval-finish-gantry.js',
  '/assets/ride-bike-catalog.js?v=1', '/assets/ride-bike-settings.css?v=1',
  '/assets/ride-hud-layout.css?v=10', '/assets/live-riders-hud-policy.mjs', '/assets/ride-kpi-labels.js?v=2', '/assets/ride-cornering.js?v=1', '/assets/ride-cornering.js?v=2', '/assets/ride-cornering.js?v=3', '/assets/ride-hud-layout.js?v=4', '/assets/warmup-cockpit.mjs', '/assets/warmup-cockpit.mjs?v=2', '/assets/warmup-cockpit.mjs?v=3', '/assets/warmup-cockpit.mjs?v=4', '/assets/outside-weather.mjs', '/assets/cockpit-effort-motion.mjs', '/assets/ride-hud-layout.js?v=3', '/assets/ride-climb-detail.css?v=2', '/assets/ride-climb-detail.js?v=4',
  '/assets/bicycle-dimensions.js?v=1', '/assets/rider-studio.js?v=3', '/', '/index.html', '/ride.html', '/account.html', '/account-bootstrap.js', '/account-ui.js',
  '/firebase/account-page.js', '/firebase/config.js', '/firebase/vride-firebase.js', '/firebase/durable-ride-archive.mjs', '/firebase/owner-training-plan.mjs', '/firebase/owner-ftp-history.mjs', '/firebase/owner-native-measured-evidence.mjs', '/firebase/durable-owner-gps.mjs', '/firebase/durable-derived-gps.mjs', '/firebase/storage-policy.mjs', '/firebase/cloud-storage-watcher.mjs', '/firebase/realtime-presence.mjs',
  '/i18n.js', '/i18n.js?v=28', '/locales.json?v=35', '/assets/landing-primary.css?v=9', '/assets/strava-unsynced-modal.mjs?v=1', '/assets/indoor-preparation.css?v=2', '/assets/indoor-preparation.mjs?v=2', '/assets/analysis-workspace.css?v=16', '/assets/ride-environment-ui.mjs?v=7', '/assets/orangestats-environment-import.mjs', '/assets/ride-environment-weather.mjs', '/assets/ride-environment-local.mjs?v=3', '/assets/ride-environment-local-worker.mjs', '/assets/analysis-workspace.mjs?v=36', '/assets/analysis-recorded-climbs.mjs?v=2', '/assets/history-enrichment-policy.mjs', '/assets/history-station-weather.mjs', '/assets/history-weather-era5-fallback.mjs', '/assets/analysis-year-charts.mjs?v=2', '/assets/analysis-eddington-charts.mjs?v=2', '/assets/analysis-sensor-distributions.mjs', '/assets/analysis-gear-usage.mjs', '/assets/analysis-climbing-density.mjs', '/assets/analysis-dashboard-charts.mjs?v=4', '/assets/history-bag-place-index.mjs', '/assets/history-reverse-geo-manager.mjs?v=2', '/assets/history-reverse-geo-ui.mjs?v=2', '/assets/history-reverse-geo-store.mjs', '/assets/history-reverse-geo-job.mjs?v=2', '/assets/history-reverse-geo-worker.mjs?v=2', '/assets/history-reverse-geo.mjs?v=1', '/assets/strava-stream-analysis-manager.mjs?v=2', '/assets/strava-stream-analysis-ui.mjs?v=2', '/assets/strava-stream-analysis.mjs?v=2', '/assets/strava-stream-analysis-worker.mjs?v=2',  '/assets/history-enrichment-ui.css?v=2', '/assets/history-enrichment-ui.mjs?v=6', '/assets/history-noaa-ghcnh.mjs?v=1', '/assets/history-weather-owner-gps.mjs?v=2', '/assets/history-weather-public-archive.mjs', '/assets/history-weather-dwd-public.mjs', '/assets/history-knmi-public-cache.mjs', '/assets/analysis-advanced.css?v=2', '/assets/analysis-advanced.mjs?v=9', '/assets/analysis-advanced-model.mjs?v=3', '/assets/analytics-timespan.mjs', '/assets/analytics-efforts.mjs', '/assets/analysis-workspace-model.mjs?v=3', '/assets/analytics-summary.mjs', '/assets/analysis-table-sort.mjs', '/assets/strava-summary-enrichment.mjs', '/assets/indiana-background.mjs', '/assets/indiana-background-model.mjs', '/assets/indiana-background-worker.mjs', '/assets/analysis-orange-lists.mjs?v=2', '/assets/analysis-indiana-model.mjs?v=4', '/assets/analysis-indiana-ui.mjs?v=4', '/assets/indiana-countries.mjs?v=2', '/assets/explore-workspace.css?v=1', '/assets/explore-workspace.mjs?v=1', '/assets/explore-workspace.mjs', '/assets/outdoor-owner-gpx-panel.mjs', '/assets/outdoor-owner-original-gpx.mjs', '/assets/osm-offline-graph.mjs', '/assets/outdoor-new-road-provider.mjs', '/assets/explore-durable-gps-panel.mjs', '/assets/explore-durable-gps-panel.css', '/assets/explore-private-map.mjs', '/assets/geo-basemap.css?v=1', '/assets/geo-basemap.mjs', '/assets/vendor/leaflet/leaflet.js', '/assets/vendor/leaflet/leaflet.css', '/assets/vendor/leaflet/images/layers-2x.png', '/assets/vendor/leaflet/images/layers.png', '/assets/vendor/leaflet/images/marker-icon-2x.png', '/assets/vendor/leaflet/images/marker-icon.png', '/assets/vendor/leaflet/images/marker-shadow.png', '/assets/explore-owner-geometry.mjs', '/assets/explore-original-gps.mjs', '/assets/explore-original-gps.mjs?v=2', '/assets/original-gps-elevation.mjs', '/assets/original-gps-elevation-profile.mjs', '/assets/explore-bulk-original-gps.mjs', '/assets/outdoor-route-creator-panel.mjs', '/assets/outdoor-route-creator-panel.css?v=2', '/assets/outdoor-route-creator.mjs', '/assets/outdoor-known-road-panel.mjs', '/assets/outdoor-known-road-source.mjs', '/assets/outdoor-known-road-graph.mjs', '/assets/outdoor-route-weather.mjs', '/assets/analytics-explorer.mjs', '/assets/analytics-stats-tiles.mjs', '/assets/training-ui.mjs?v=11', '/assets/analysis-workspace.mjs?v=32', '/assets/training-insights-details.mjs', '/assets/training-insights-details.mjs?v=2', '/assets/training-insights-model.mjs', '/assets/training-insights-ui.mjs', '/assets/training-insights.css', '/assets/training-ui.mjs?v=13', '/assets/training-strava-enrichment.mjs?v=1', '/assets/owner-training-data.mjs?v=3', '/assets/owner-training-launcher.mjs', '/assets/training-ui.css?v=7', '/assets/training-ui-model.mjs', '/assets/training-ui-model.mjs?v=3', '/assets/training-studio-analytics.mjs', '/assets/training-ride-metrics.mjs', '/assets/training-session-ftp.mjs', '/assets/training-power-core.mjs', '/assets/measured-power-evidence.mjs', '/assets/native-evidence-live-bridge.mjs', '/assets/native-sensor-evidence.mjs', '/assets/training-planning-core.mjs', '/controls.css', '/manifest.webmanifest',
  '/assets/track-lap-engine.js', '/assets/one-km-track-scene.js', '/assets/track-lap-ui.js', '/assets/track-lap.css', '/assets/graphics-settings.js?v=1', '/assets/activity-analysis-chart.js?v=4', '/assets/activity-detail-dashboard.js?v=7', '/assets/activity-detail-dashboard.css?v=5', '/assets/tacx-fec.mjs?v=2', '/assets/ride-diagnostics.js?v=2', '/assets/ride-frame-pacing.js?v=1',
  '/assets/world-windy.js?v=3', '/assets/world-windy.js?v=4', '/assets/world-windy.js?v=5', '/assets/world-windy.js?v=6', '/assets/world-scenery.js?v=7', '/assets/world-scenery.js?v=6', '/assets/world-scenery.js?v=5', '/assets/world-landscape-art.js?v=3', '/assets/world-landscape-art.js?v=4', '/assets/landscape-habitats.js?v=4', '/assets/near-tree-lod.mjs', '/assets/near-tree-lod.mjs?v=4', '/assets/world-landscape-art.js?v=5', '/assets/near-tree-pine-spray.png', '/assets/near-tree-broadleaf-spray.png', '/assets/near-tree-cypress.glb', '/assets/landscape-habitats.js?v=1', '/assets/landscape-habitats.js?v=3', '/assets/landscape-homestead.js?v=1', '/assets/landscape-sky.js?v=2', '/assets/landscape-sky.js?v=3', '/assets/simulated-france-atmosphere.mjs?v=1', '/assets/vride-regional-habitats.webp?v=1', '/assets/vride-cloudbanks.webp?v=1', '/assets/vride-flemish-foliage.webp?v=1', '/assets/ride-settlement-kit.js?v=11', '/assets/settlement-architecture-variation.js?v=1', '/assets/borderlands-masonry.webp', '/assets/strava-sahara.js?v=1', '/assets/strava-preview.js?v=3', '/assets/strava-preview.js?v=4', '/assets/owner-original-import-job.mjs?v=1', '/assets/owner-original-archive-adapter.mjs?v=1', '/assets/owner-original-source-registry.mjs?v=1', '/assets/owner-original-import-ui.mjs?v=1', '/assets/strava-preview-intro.css?v=1', '/assets/strava-preview-intro.mjs?v=1', '/assets/sahara-dune-shading.js?v=2', '/assets/dry-regional-scenery.js?v=2', '/assets/dry-date-palm.js?v=1', '/assets/world-road-materials.js?v=4', '/assets/world-asphalt-moisture.mjs?v=2', '/assets/world-roadbed.js?v=2', '/assets/world-roadbed.js?v=3', '/assets/ride-surface.js?v=5', '/assets/ride-surface.js?v=7', '/assets/world-crossing-heights.js?v=4', '/assets/world-crossing-bridge.js?v=2', '/assets/standalone-roadbed.js?v=1', '/assets/world-habitat-relief.js?v=1', '/assets/stelvio-road-support.js?v=11', '/assets/stelvio-valley-bedding.mjs?v=1', '/assets/stelvio-return-cliffs.js?v=1', '/assets/pienza-hills-bedding.mjs?v=3', '/assets/tuscan-connector-viaduct.mjs?v=3', '/assets/viaduct-surface.mjs?v=1', '/assets/ride-load-transition.js?v=2', '/assets/world-road-streaming.js?v=1', '/assets/world-roadside.js?v=2', '/assets/world-circuits.js?v=28', '/assets/world-circuits.js?v=29', '/assets/world-circuits.js?v=31', '/assets/world-route-comparison.js?v=1', '/assets/world-coast.js?v=6', '/assets/world-mountain-terrain.js?v=9', '/assets/world-terrain-worker.js?v=4', '/world-atlas.css?v=12', '/assets/world-circuit-lap-hud.js?v=2', '/assets/world-lap-plan.mjs?v=1', '/assets/world-lap-plan.mjs?v=2', '/assets/ride-roadside-life.js?v=11', '/assets/ride-roadside-life.js?v=12', '/assets/ride-roadside-life.js?v=13', '/assets/ride-roadside-life.js?v=14', '/assets/roadside-human-lod.mjs?v=2', '/assets/sheep-visual-kit.mjs?v=1', '/assets/ride-wildlife-crossing.js?v=2', '/assets/ride-roadside-models.js?v=7', '/assets/vendor/three/0.160.0/examples/jsm/loaders/GLTFLoader.js', '/assets/vendor/three/0.160.0/examples/jsm/utils/SkeletonUtils.js', '/assets/ride-history.css?v=4', '/assets/ride-history-ui.js?v=7', '/assets/durable-history-controller.mjs', '/assets/strava-history-store.mjs?v=1', '/assets/strava-history-import-ui.mjs?v=3', '/assets/strava-export-import.mjs?v=3', '/assets/strava-original-details.mjs?v=4', '/assets/strava-original-detail-store.mjs?v=3', '/assets/strava-original-detail-ui.mjs?v=4', '/assets/strava-fit-original.mjs?v=2', '/assets/vendor/fit-file-parser-raw-7.1.0.mjs', '/assets/ride-metric-preferences.js?v=1', '/assets/ride-climb-records.js?v=4', '/assets/ride-history-data.js?v=1', '/assets/world-atlas-picker.js?v=3', '/assets/world-atlas-picker.js?v=4', '/assets/world-atlas-picker.js?v=6', '/assets/climb-event-ui.js?v=4', '/assets/climb-telemetry.mjs?v=1', '/assets/race-hud.js?v=2', '/assets/race-hud.js?v=3', '/assets/race-hud.css?v=1', '/assets/race-hud.css?v=2', '/assets/race-simulation.js?v=5', '/assets/race-simulation.js?v=6', '/assets/race-simulation.js?v=7', '/assets/world-tuesday-loop.js?v=1', '/assets/tuesday-spiral-terrain.mjs', '/assets/native-mountain-death-world.mjs', '/assets/mountain-death-flags.mjs', '/assets/mountain-death-scenery.mjs', '/assets/world-map-graph.js?v=41', '/assets/world-map-graph.js?v=42', '/assets/world-map-graph.js?v=44', '/assets/borderlands-pienza-links.js?v=1', '/assets/pienza-forward.js?v=3', '/assets/world-gpx-route-data.js?v=4', '/assets/stelvio-route-data.js?v=1', '/assets/stelvio-valley-return-data.js?v=1', '/assets/road-corridor.js?v=7', '/assets/world-route-runtime.js?v=22', '/assets/world-route-runtime.js?v=24', '/assets/world-route-geometry.js?v=19', '/assets/world-route-geometry.js?v=21', '/assets/world-junctions.js?v=4', '/assets/world-connector-curves.js?v=3', '/assets/world-connector-detours.js?v=3', '/assets/world-time-trials.js?v=9', '/assets/world-time-trials.js?v=10', '/assets/cycling-physics.js?v=4',
  '/assets/vendor/three/0.160.0/build/three.module.js',
  '/assets/vendor/three/0.160.0/examples/jsm/objects/Sky.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/EffectComposer.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/MaskPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/OutputPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/Pass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/RenderPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/ShaderPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/CopyShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/LuminosityHighPassShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/OutputShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
  '/assets/icsa-logo.svg', '/assets/icsa-home-ride-hero.png',
  '/assets/icons/icon-32.png', '/assets/icons/icon-180.png',
  '/assets/icons/icon-192.png', '/assets/icons/icon-512.png',
  '/assets/icons/maskable-192.png', '/assets/icons/maskable-512.png'
  '/assets/strava-auto-sync.mjs?v=7', '/assets/strava-stream-analysis-manager.mjs?v=3', '/assets/strava-stream-analysis-worker.mjs?v=3', '/assets/strava-stream-analysis.mjs', '/assets/strava-stream-analysis.mjs?v=3', '/assets/strava-sync.mjs?v=12', '/assets/strava-training-sensors.mjs', '/assets/training-insights-details.mjs?v=3', '/assets/training-strava-enrichment.mjs', '/assets/training-strava-enrichment.mjs?v=2', '/assets/training-studio-analytics.mjs?v=2', '/assets/training-ui-model.mjs?v=4', '/assets/training-ui.mjs?v=14',
  '/assets/quick-pacers.mjs?v=1', '/assets/ride-control-center.css?v=1', '/assets/ride-control-center.mjs?v=1', '/assets/ride-hud-layout.js?v=7', '/assets/ride-race-steer-ui.js?v=2',
  '/assets/cockpit-effort-motion.mjs?v=2',
  '/assets/simulated-road-structures.mjs?v=11', '/assets/stelvio-road-support.js?v=14',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('icsa-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

const cacheResponse = (event, request, response) => {
  if (!response.ok) return response;
  const copy = response.clone();
  event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {}));
  return response;
};

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/version.js') {
    event.respondWith(fetch(request));
    return;
  }
  if (url.pathname.startsWith('/firebase/') || ['/account-bootstrap.js', '/account-ui.js', '/locales.json'].includes(url.pathname)) {
    event.respondWith(fetch(request).then(response => {
      return cacheResponse(event, request, response);
    }).catch(() => caches.match(request)));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      return cacheResponse(event, request, response);
    }).catch(async () => (await caches.match(request)) || (url.pathname.endsWith('/ride.html') ? caches.match('/ride.html') : caches.match('/index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    return cacheResponse(event, request, response);
  })));
});


