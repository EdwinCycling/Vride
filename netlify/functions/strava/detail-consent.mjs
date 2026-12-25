export const DETAIL_CONSENT='strava-own-selected-details-v1';

export function validDetailConsent(connection,syncVersion){
 return Boolean(connection?.athlete?.id&&connection.syncConsentVersion===syncVersion&&
  String(connection.scope||'').split(/[ ,]+/).includes('activity:read_all'));
 // The single Strava sync toggle covers own ride details, streams, places and weather.
}
