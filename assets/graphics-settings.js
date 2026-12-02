export const GRAPHICS_DETAIL_MIN = 0;
export const GRAPHICS_DETAIL_MAX = 100;
export const GRAPHICS_DETAIL_STEP = 5;

export function clampGraphicsDetail(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 45;
  return Math.max(GRAPHICS_DETAIL_MIN, Math.min(GRAPHICS_DETAIL_MAX, Math.round(numeric)));
}

export function defaultGraphicsDetail({ cores = 4, memory = 4 } = {}) {
  const safeCores = Number.isFinite(Number(cores)) && Number(cores) > 0 ? Number(cores) : 4;
  const safeMemory = Number.isFinite(Number(memory)) && Number(memory) > 0 ? Number(memory) : 4;
  if (safeCores <= 4 || safeMemory <= 4) return 35;
  if (safeCores >= 8 && safeMemory >= 8) return 60;
  return 50;
}

export function migrateGraphicsDetail(rawSettings = {}, hardware = {}) {
  if (rawSettings && rawSettings.graphicsDetail !== undefined && rawSettings.graphicsDetail !== null && rawSettings.graphicsDetail !== '') {
    const parsed = Number(rawSettings.graphicsDetail);
    if (Number.isFinite(parsed)) return clampGraphicsDetail(parsed);
  }
  const legacy = rawSettings?.worldGraphics;
  if (legacy === 'quality') return 85;
  if (legacy === 'performance') return 30;
  return defaultGraphicsDetail(hardware);
}

export function graphicsTierLabel(detail) {
  const d = clampGraphicsDetail(detail);
  if (d < 25) return 'Highest FPS';
  if (d < 50) return 'Smooth';
  if (d < 75) return 'Balanced';
  return 'High detail';
}

export function graphicsProfile(detail, { devicePixelRatio = 1, worldRoute = false } = {}) {
  const d = clampGraphicsDetail(detail);
  const t = d / 100;
  const dpr = Math.max(1, Number(devicePixelRatio) || 1);
  const maxDpr = Math.min(dpr, 1.85);
  const minDpr = 0.65;
  const pixelRatio = Number((minDpr + (maxDpr - minDpr) * t).toFixed(3));
  const shadowsEnabled = d >= 35;
  const shadowMapSize = d >= 65 ? 2048 : d >= 35 ? 1024 : 0;
  const treeShadowsEnabled = d >= 65;
  const composerEnabled = d >= 55;
  const effectT = composerEnabled ? (d - 55) / 45 : 0;

  return {
    detail: d,
    tierKey: graphicsTierLabel(d),
    legacyMode: d >= 60 ? 'quality' : 'performance',
    pixelRatio,
    shadowsEnabled,
    shadowMapSize,
    shadowRadius: d >= 75 ? 2.2 : 1.4,
    treeShadowsEnabled,
    composerEnabled,
    bloomScale: composerEnabled ? 0.55 + effectT * 0.55 : 0,
    raysScale: composerEnabled ? 0.5 + effectT * 0.55 : 0,
    sceneryDensity: 0.22 + t * 0.78,
    meadowDensity: 0.22 + t * 0.78,
    terrainDensity: 0.75 + t * 0.25,
    propDensity: d < 15 ? 0.15 : 0.25 + t * 0.75,
    particleDensity: 0.25 + t * 0.75,
    chunkRadius: Math.round(115 + t * 145),
    chunkUnloadRadius: Math.round(190 + t * 170),
    worldTreeRadius: Math.round(650 + t * 1750),
    cameraFar: Math.round(2800 + t * 6200),
    motesVisible: d >= 20
  };
}
