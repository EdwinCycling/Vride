// RawData-style columns computed in memory for the selected ride only.
// Station observations describe a nearby station, not an on-bike sensor.
const finite = x => typeof x === 'number' && Number.isFinite(x) ? x : null;
const rounded = (x, places = 1) => x === null ? null : Number(x.toFixed(places));

export function beaufortFromKmh(value) {
  const speed = finite(value);
  if (speed === null || speed < 0) return null;
  const thresholds = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  return thresholds.findIndex(limit => speed < limit) < 0
    ? 12 : thresholds.findIndex(limit => speed < limit);
}

// Standard wind chill formula applies at <= 10 °C and wind > 4.8 km/h.
export function windChillC(temperature, windKmh) {
  const t = finite(temperature), v = finite(windKmh);
  if (t === null || v === null || t > 10 || v <= 4.8 || t < -90 || v > 360) return null;
  const p = v ** 0.16;
  return rounded(13.12 + 0.6215 * t - 11.37 * p + 0.3965 * t * p);
}

// Match the formulas in OrangeStats RawData, which use rounded km/h and °C.
// Its Beaufort lookup intentionally ends at 9. The standard value is separate.
export function orangeStatsWeatherFormulas(temperature, windKmh) {
  const temperatureC=finite(temperature),speed=finite(windKmh);
  if(speed===null||speed<0)return {orangeWindBft:null,orangeWindChillC:null};
  const v=Math.round(speed);
  const thresholds=[5,11,19,28,38,49,61,74];
  const orangeWindBft=v===1?0:(thresholds.findIndex(limit=>v<=limit)<0?9:thresholds.findIndex(limit=>v<=limit)+1);
  if(temperatureC===null)return {orangeWindBft,orangeWindChillC:null};
  const t=Math.sign(temperatureC)*Math.round(Math.abs(temperatureC));
  const p=v**0.16;
  const orangeWindChillC=rounded(t<=10?13.2+0.6215*t-11.37*p+0.3965*t*p:t);
  return {orangeWindBft,orangeWindChillC};
}

export function stravaCheckpointColumns(label, weather, point=null) {
  const place = label?.place, obs = weather?.observation, station = weather?.station;
  const temperatureC = finite(obs?.temperatureC);
  const speed = finite(obs?.windSpeedMps);
  const windSpeedKmh = speed !== null && speed >= 0 ? rounded(speed * 3.6) : null;
  return {
    latitude:finite(point?.latitude),
    longitude:finite(point?.longitude),
    geoPlace: place?.name || null,
    geoCity: place?.municipality || place?.name || null,
    geoCounty: null, // The bundled sources do not establish a county.
    geoCountry: label?.countryCode || place?.countryCode || null,
    geoState: place?.region || null,
    geoSource: place?.source || null,
    weatherStationId: station?.id || null,
    weatherStationName: station?.name || null,
    weatherObservedAt: obs?.observedAt || null,
    weatherHourUtc:typeof obs?.observedAt==='string'&&Number.isFinite(Date.parse(obs.observedAt))
      ?new Date(obs.observedAt).getUTCHours():null,
    weatherStationDistanceKm: finite(station?.distanceKm),
    temperatureC,
    windSpeedKmh,
    windFromDeg: finite(obs?.windFromDeg),
    precipitationMm: obs?.precipitation?.trace ? null : finite(obs?.precipitation?.amountMm),
    precipitationPeriodMinutes: finite(obs?.precipitation?.periodMinutes),
    precipitationTrace: obs?.precipitation?.trace === true,
    windBft: beaufortFromKmh(windSpeedKmh),
    windChillC: windChillC(temperatureC, windSpeedKmh),
    ...orangeStatsWeatherFormulas(temperatureC,windSpeedKmh),
    // These are not supplied by the bundled station records.
    windGustKmh: null,
    pressureHpa: null,
    sunshineMinutes: null,
    weatherCode: null
  };
}
