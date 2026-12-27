// Countries describe the route's geographic reference. Virtual roads without
// a geographic reference remain unassigned.
export const ROUTE_COUNTRIES=Object.freeze({
 NL:'Nederland',BE:'België',FR:'Frankrijk',IT:'Italië',GB:'Verenigd Koninkrijk'
});
const packages={coast:'NL',france:'FR',sellaronda:'IT'};
const edgeCountries=[
 [/^(leuven|tuesday-flanders|flanders-)/,'BE'],
 [/^(pienza-|.*-pienza-|.*-pienza$|border-pienza-|border-start-outbound-to-pienza|border-return-north-branch)/,'IT'],
 [/^leckhampton-|^leck-south-|^valley-north-leck/,'GB'],
 [/^stelvio-/,'IT']
];
export function worldRouteCountries(legs){
 return [...new Set((legs??[]).flatMap(leg=>{
  const id=typeof leg==='string'?leg.replace(/^-/,''):(leg.edge?.sourceEdgeId??leg.edgeId);
  const match=edgeCountries.find(([pattern])=>pattern.test(id??''));
  return match?[match[1]]:[];
 }))];
}
export function routeCountries(route){
 if(Array.isArray(route?.countryCodes))return [...new Set(route.countryCodes.filter(c=>Object.hasOwn(ROUTE_COUNTRIES,c)))];
 const code=packages[route?.betaPackage]??(route?.id==='gardena'?'IT':null);
 return code?[code]:[];
}
// World Tour is a virtual catalogue and can span several countries.
export function isWorldTourRoute(route){
 return ['world-circuit','world-mountain','time-trial'].includes(route?.originKey);
}
export function matchesRouteCountry(route,code){
 if(code==='world-tour')return isWorldTourRoute(route);
 const countries=routeCountries(route);
 return !code||(code==='unassigned'?countries.length===0:countries.includes(code));
}
const flags={
 NL:'<path fill="#ae1c28" d="M0 0h30v7H0z"/><path fill="#fff" d="M0 7h30v7H0z"/><path fill="#21468b" d="M0 14h30v7H0z"/>',
 BE:'<path fill="#171717" d="M0 0h10v21H0z"/><path fill="#fdda24" d="M10 0h10v21H10z"/><path fill="#ef3340" d="M20 0h10v21H20z"/>',
 FR:'<path fill="#0055a4" d="M0 0h10v21H0z"/><path fill="#fff" d="M10 0h10v21H10z"/><path fill="#ef4135" d="M20 0h10v21H20z"/>',
 IT:'<path fill="#009246" d="M0 0h10v21H0z"/><path fill="#fff" d="M10 0h10v21H10z"/><path fill="#ce2b37" d="M20 0h10v21H20z"/>',
 GB:'<path fill="#012169" d="M0 0h30v21H0z"/><path stroke="#fff" stroke-width="4" d="m0 0 30 21M30 0 0 21"/><path stroke="#c8102e" stroke-width="1.5" d="m0 0 30 21M30 0 0 21"/><path stroke="#fff" stroke-width="7" d="M15 0v21M0 10.5h30"/><path stroke="#c8102e" stroke-width="4" d="M15 0v21M0 10.5h30"/>'
};
export function routeFlagMarkup(route){
 return routeCountries(route).map(code=>'<span class="rl-country"><svg viewBox="0 0 30 21" role="img" aria-label="'+ROUTE_COUNTRIES[code]+'">'+flags[code]+'</svg><span>'+ROUTE_COUNTRIES[code]+'</span></span>').join('');
}
