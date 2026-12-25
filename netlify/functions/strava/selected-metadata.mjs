/** Additional fields from the selected activity detail response only.
 * These fields are never added to the bulk summary archive. */
export function selectedStravaMetadata(row) {
  const numeric = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
  const text = v => typeof v === 'string' && v.trim() && v.length <= 120 && !/[\x00-\x1f\x7f]/.test(v) ? v.trim() : null;
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000?v:null;
  const gearId = typeof row?.gear_id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(row.gear_id) ? row.gear_id : null;
  return {
    gearId,
    gearName: text(row?.gear?.name),
    deviceName: text(row?.device_name),
    averageTemperatureC: numeric(row?.average_temp, -100, 75),
    minimumElevationM: numeric(row?.elev_low, -12000, 10000),
    maximumElevationM: numeric(row?.elev_high, -12000, 10000),
    calories: numeric(row?.calories, 0, 100000),
    personalRecordCount: count(row?.pr_count),
    achievementCount: count(row?.achievement_count),
    kudosCount: count(row?.kudos_count),
    sufferScore: count(row?.suffer_score),
    athleteCount: count(row?.athlete_count)
  };
}
