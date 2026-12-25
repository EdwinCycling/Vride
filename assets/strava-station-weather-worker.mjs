import {stravaOwnerLocation} from './history-strava-geo-policy.mjs';
import {loadFixedPublicWeatherForTimes} from './history-weather-public-archive.mjs';
import {selectStravaStationWeather} from './history-station-weather.mjs';

// Public archive requests always use fixed URLs. Checkpoints never leave this worker.
self.onmessage = async ({data}) => {
  const {id, locations} = data || {};
  if (!Number.isSafeInteger(id)) return;
  try {
    if (!Array.isArray(locations) || !locations.length || locations.length > 3) throw Error();
    const points = locations.map(p => stravaOwnerLocation(p, {stravaOwnerPlaceUse:true}));
    if (points.some(p => !Number.isSafeInteger(p.at))) throw Error();
    const archive = await loadFixedPublicWeatherForTimes(points.map(p => p.at));
    const result = selectStravaStationWeather({locations:points, ...archive});
    self.postMessage({id, result});
  } catch {
    self.postMessage({id, error:'Public station observations unavailable.'});
  }
};
