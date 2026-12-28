// Display-only helper: planned route totals are whole km; measured metres stay exact.
const formatters=new Map();
function formatter(locale){if(!formatters.has(locale))formatters.set(locale,new Intl.NumberFormat(locale,{maximumFractionDigits:0}));return formatters.get(locale);}
export function routeDistanceValue(m,locale='nl-NL'){
 if(!Number.isFinite(m)||m<0)return '—';
 return m>0&&m<1000?'<1':formatter(locale).format(m/1000);
}
export function routeDistanceLabel(m,locale='nl-NL'){
 const value=routeDistanceValue(m,locale);return value==='—'?value:value+' km';
}

// Profile ticks are station references rather than total route distance. Use
// whole metres on short profiles to avoid several identical rounded ticks.
export function routeProfileStationLabel(m,total,locale='nl-NL'){
 return total<4000?formatter(locale).format(m)+' m':routeDistanceLabel(m,locale);
}
