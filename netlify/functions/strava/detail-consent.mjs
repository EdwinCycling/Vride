export const DETAIL_CONSENT='strava-own-selected-details-v1';

export function validDetailConsent(connection,syncVersion){
 return Boolean(connection?.athlete?.id&&connection.syncConsentVersion===syncVersion&&
  String(connection.scope||'').split(/[ ,]+/).includes('activity:read_all')&&
  connection.detailConsentVersion===DETAIL_CONSENT&&Number.isFinite(connection.detailConsentAt)&&connection.detailConsentAt>0);
}
