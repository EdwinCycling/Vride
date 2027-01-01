// Countries describe the route's geographic reference. Virtual roads without
// a geographic reference remain unassigned.
export const ROUTE_COUNTRIES=Object.freeze({
 NL:'Nederland',BE:'België',FR:'Frankrijk',IT:'Italië',GB:'Verenigd Koninkrijk',BR:'Brazilië',NO:'Noorwegen',CY:'Cyprus',AT:'Oostenrijk',LY:'Libië',ES:'Spanje',CH:'Zwitserland',US:'Verenigde Staten',JP:'Japan',ID:'Indonesië'
});
const packages={coast:'NL',france:'FR',sellaronda:'IT'};
// The scenic regions are fictional landscapes inspired by these countries.
// Connecting roads stay neutral so a mixed ride lists only the places visited.
const scenicCountries={snowridge:'CH',mirage:'US',redstone:'US',neon:'JP',crown:'GB',sakura:'JP',azure:'ID',arches:'US'};
const edgeCountries=[
 ...Object.entries(scenicCountries).map(([id,code])=>[new RegExp('^scenicloop-'+id+'(?:-|$)'),code]),
 [/^pine-hollow-mtb$/,'AT'],[/^sahara-dunes$/,'LY'],[/^windy-canyon$/,'ES'],[/^track-loop$/,'NL'],[/^coral-passage$/,'CY'],[/^emerald-canopy$/,'BR'],[/^fjord-frost$/,'NO'],
 [/^(leuven|tuesday-flanders|flanders-)/,'BE'],
 [/^(pienza-|.*-pienza-|.*-pienza$|border-pienza-|border-start-outbound-to-pienza|border-return-north-branch)/,'IT'],
 [/^leckhampton-|^leck-south-|^valley-north-leck/,'GB'],
 [/^stelvio-/,'IT'],[/^albula-(?:road-|rail$)/,'CH']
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
 const regions={'Vlaanderen':'BE','Nederlandse kust':'NL','Nederland':'NL','Dolomieten':'IT','Franse Alpen':'FR','Engeland':'GB','Graubünden':'CH'};
 const code=packages[route?.betaPackage]??regions[route?.region]??(route?.id==='gardena'?'IT':route?.id==='track-one'?'NL':null);
 return code?[code]:[];
}
// World Tour is a virtual catalogue and can span several countries.
export function isWorldTourRoute(route){
 return ['world-circuit','world-mountain','time-trial','generated-profile'].includes(route?.originKey)||route?.id==='valley';
}
export function matchesRouteCountry(route,code){
 if(code==='world-tour')return isWorldTourRoute(route);
 const countries=routeCountries(route);
 return !code||(code==='unassigned'?countries.length===0:countries.includes(code));
}
const flags={
 CH:'<path fill="#d52b1e" d="M0 0h30v21H0z"/><path fill="white" d="M13 4h4v5h5v4h-5v5h-4v-5H8V9h5z"/>',
 JP:'<path fill="white" d="M0 0h30v21H0z"/><circle fill="#bc002d" cx="15" cy="10.5" r="6.3"/>',
 ID:'<path fill="#ce1126" d="M0 0h30v10.5H0z"/><path fill="white" d="M0 10.5h30V21H0z"/>',
 US:'<path fill="white" d="M0 0h30v21H0z"/><path stroke="#b22234" stroke-width="1.62" d="M0 .81h30M0 4.04h30M0 7.27h30M0 10.5h30M0 13.73h30M0 16.96h30M0 20.19h30"/><path fill="#3c3b6e" d="M0 0h12v11.3H0z"/><path fill="white" d="M2 2h1v1H2zm3 0h1v1H5zm3 0h1v1H8zM3.5 4h1v1h-1zm3 0h1v1h-1zm3 0h1v1h-1zM2 6h1v1H2zm3 0h1v1H5zm3 0h1v1H8zM3.5 8h1v1h-1zm3 0h1v1h-1zm3 0h1v1h-1z"/>',
 AT:'<path fill="#ed2939" d="M0 0h30v21H0z"/><path fill="white" d="M0 7h30v7H0z"/>',
 LY:'<path fill="#e70013" d="M0 0h30v21H0z"/><path fill="#000" d="M0 5.25h30v10.5H0z"/><path fill="#239e46" d="M0 15.75h30V21H0z"/><path fill="#fff" d="M16 7a3.5 3.5 0 1 0 0 7 3 3 0 1 1 0-7zM18.5 8.5l.5 1.5h1.6l-1.3.9.5 1.5-1.3-.9-1.3.9.5-1.5-1.3-.9H18z"/>',
 ES:'<path fill="#aa151b" d="M0 0h30v21H0z"/><path fill="#f1bf00" d="M0 5.25h30v10.5H0z"/><path fill="#aa151b" d="M7 9h4v4l-2 1-2-1zM7 8h4v1H7z"/>',
 NO:'<path fill="#ba0c2f" d="M0 0h30v21H0z"/><path stroke="white" stroke-width="5.4" d="M11 0v21M0 10.5h30"/><path stroke="#00205b" stroke-width="2.7" d="M11 0v21M0 10.5h30"/>',
 BR:'<path fill="#009739" d="M0 0h30v21H0z"/><path fill="#ffdf00" d="M2 10.5 15 2l13 8.5L15 19z"/><circle cx="15" cy="10.5" r="5" fill="#002776"/><path fill="none" stroke="white" d="M10.3 9q5-1 9.2 3.4"/><path fill="white" d="M12 11h.7v.7H12zm2 2h.7v.7H14zm3-5h.7v.7H17zm0 5h.7v.7H17z"/>',
 CY:'<path fill="white" d="M0 0h30v21H0z"/><path fill="#d57800" d="M6 9l4 .3 2-2.2 5-.3 8-3.5-5.8 4.8-.4 1.5 2 1.3-3.8-.2-2.8 1.8-2-.6-2 1-3.3-1.6z"/><path fill="none" stroke="#4e5b31" d="M8 14q3 2.8 8 3m6-3q-3 2.8-8 3M10 14l1 2-2-.4m11-1.6-1 2 2-.4"/>',
 NL:'<path fill="#ae1c28" d="M0 0h30v7H0z"/><path fill="#fff" d="M0 7h30v7H0z"/><path fill="#21468b" d="M0 14h30v7H0z"/>',
 BE:'<path fill="#171717" d="M0 0h10v21H0z"/><path fill="#fdda24" d="M10 0h10v21H10z"/><path fill="#ef3340" d="M20 0h10v21H20z"/>',
 FR:'<path fill="#0055a4" d="M0 0h10v21H0z"/><path fill="#fff" d="M10 0h10v21H10z"/><path fill="#ef4135" d="M20 0h10v21H20z"/>',
 IT:'<path fill="#009246" d="M0 0h10v21H0z"/><path fill="#fff" d="M10 0h10v21H10z"/><path fill="#ce2b37" d="M20 0h10v21H20z"/>',
 GB:'<path fill="#012169" d="M0 0h30v21H0z"/><path stroke="#fff" stroke-width="4" d="m0 0 30 21M30 0 0 21"/><path stroke="#c8102e" stroke-width="1.5" d="m0 0 30 21M30 0 0 21"/><path stroke="#fff" stroke-width="7" d="M15 0v21M0 10.5h30"/><path stroke="#c8102e" stroke-width="4" d="M15 0v21M0 10.5h30"/>'
};
export function routeFlagMarkup(route){
 const codes=routeCountries(route);
 if(!codes.length)return '<span class="rl-country rl-country-virtual"><svg viewBox="0 0 30 21" role="img" aria-label="Virtuele wereld"><circle cx="15" cy="10.5" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 10.5h18M15 1.5c-7 5-7 13 0 18m0-18c7 5 7 13 0 18" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><span>Virtuele wereld</span></span>';
 const reference=isWorldTourRoute(route)&&!route.geographicSource?' · inspiratie':'';
 return codes.map(code=>'<span class="rl-country" title="'+ROUTE_COUNTRIES[code]+(isWorldTourRoute(route)&&code==='ES'?' · Fuerteventura (inspiratie)':reference)+'"><svg viewBox="0 0 30 21" role="img" aria-label="'+ROUTE_COUNTRIES[code]+reference+'">'+flags[code]+'</svg><span>'+ROUTE_COUNTRIES[code]+reference+'</span></span>').join('');
}
