// Curated itineraries on the existing world road graph. A minus sign rides
// the same road in reverse. The compiler checks every junction at runtime.
export const reverseWorldLegs=edges=>[...edges].reverse().map(edge=>edge.startsWith('-')?edge.slice(1):'-'+edge);
const circuits=[],points=[];
function circuit(id,name,start,edges,description){
 circuits.push({id:'scenic-'+id,name,start,edges,category:'combined',description,catalogueKind:'combination'},
  {id:'scenic-'+id+'-return',name:name+' · tegenrichting',start,edges:reverseWorldLegs(edges),category:'combined',description,catalogueKind:'combination'});
}
function point(id,name,start,end,startLabel,finishLabel,edges,kind='point-to-point',category=kind==='climb'?'mountain':'hilly'){
 if(!['greenfell','stelvio'].includes(id))points.push({id:'tt-scenic-'+id,name,start,startLabel,finishLabel,edges,category,terrainType:'personal-mixed',catalogueKind:kind});
 points.push({id:'tt-scenic-'+id+'-return',name:finishLabel+' → '+startLabel,start:end,startLabel:finishLabel,finishLabel:startLabel,
   edges:reverseWorldLegs(edges),category,terrainType:'personal-mixed',catalogueKind:kind==='climb'?'descent':kind});
}
const coast=['coast-west','coast-east','east-bay-to-pine-trailhead'];
const toStelvio=['-stelvio-gate-to-hill','stelvio-ai-climb'];
const flandersToBorder=['-tuesday-flanders-access','tuesday-flanders-to-border','flanders-ridge-to-border-start'];
const borderToPienza=['border-start-outbound-to-pienza','border-pienza-common-north','border-pienza-common-tail','border-pienza-entry-south'];
circuit('dunes-greenfell','Duinen, kust & Greenfell','coast-start',
 ['sahara-dunes',...coast,'pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start'],
 'De duinen, de kust en de Greenfell-hellingen in één ronde.');
circuit('pine-valley','Pine Hollow, Greenfell & Alpine Valley','pine-trailhead',
 ['pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-valley-link','valley-link-to-a',
  'alpine-valley-native-a-b','alpine-valley-native-b-a','-valley-link-to-a','-greenfell-valley-link','greenfell-descent','-pine-trailhead-to-hill'],
 'Bospaadjes, Greenfell en de oorspronkelijke Alpine Valley-ronde.');
circuit('greenfell-leckhampton','Greenfell, Valley & Leckhampton','hill-gate',
 ['greenfell-climb','greenfell-valley-link','valley-link-to-a','alpine-valley-native-a-b','valley-north-leck-link',
  'leckhampton-native-a-b','leck-south-valley-link','-valley-link-to-a','-greenfell-valley-link','greenfell-descent'],
 'Via de bergkam en de dalweg langs Alpine Valley naar Leckhampton.');
circuit('wind-pine-stelvio','Windkloof, bos & Stelvio','coast-start',
 ['windy-canyon','coast-east','east-bay-to-pine-trailhead','pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb',
  'greenfell-descent',...toStelvio,'stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','bay-to-coast-start'],
 'Van de windkloof door Pine Hollow, over Greenfell en de Stelvio.');
circuit('stelvio-pine','Stelvio & Pine Hollow','stelvio-gate',
 ['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','coast-east',
  'east-bay-to-pine-trailhead','pine-hollow-mtb','pine-trailhead-to-hill','-stelvio-gate-to-hill'],
 'De Stelvio en de bosronde, verbonden via de baai.');
circuit('flanders-border','Vlaanderen & Borderlands','tuesday-flanders-start',
 ['tuesday-flanders-route','tuesday-flanders-close',...flandersToBorder,'tuesday-border-route','tuesday-border-close',
  '-flanders-ridge-to-border-start','-tuesday-flanders-to-border','tuesday-flanders-access'],
 'De Vlaamse ronde en Borderlands via de heuvelachtige verbindingsweg.');
circuit('leuven-border','Leuven, Vlaanderen & Borderlands','leuven-city-start',
 ['leuven-city-route','leuven-city-close','leuven-to-tuesday-flanders','tuesday-flanders-access','tuesday-flanders-route',
  'tuesday-flanders-close',...flandersToBorder,'tuesday-border-route','tuesday-border-close',
  '-flanders-ridge-to-border-start','-tuesday-flanders-to-border','-leuven-to-tuesday-flanders'],
 'Drie afzonderlijke rondes met de verbindingswegen tussen Leuven, Vlaanderen en Borderlands.');
circuit('bay-pienza','Baai & Toscaanse heuvels','bay-junction',
 ['bay-to-pienza-high','pienza-route','pienza-close','-bay-to-pienza-high'],
 'Van de baai naar de Pienza-ronde en langs dezelfde landweg terug.');
circuit('border-pienza-alternate','Borderlands & Pienza · lange verbinding','tuesday-border-start',
 ['tuesday-border-route','tuesday-border-close',...borderToPienza,'-pienza-route','-pienza-close',
  '-border-pienza-return-south','-border-pienza-common-tail','-border-pienza-common-north','-border-return-north-branch','-border-start-to-pienza-low'],
 'Borderlands en Toscane met de alternatieve Pienza-aansluiting.');
// Preserve both legacy route IDs and their exact saved geometry. A separate
// recommended revision swaps the two existing equal-endpoint south fork arms;
// it retains the reverse Pienza loop but avoids the two near-turnbacks.
const previousPienza=circuits.at(-2),previousPienzaReturn=circuits.at(-1);
Object.assign(previousPienza,{catalogHidden:true,catalogReplacementId:'scenic-border-pienza-alternate-v2'});
Object.assign(previousPienzaReturn,{catalogHidden:true,catalogReplacementId:'scenic-border-pienza-alternate-v2-return'});
circuit('border-pienza-alternate-v2','Borderlands & Pienza · lange verbinding','tuesday-border-start',
 previousPienza.edges.map(edge=>edge==='border-pienza-entry-south'?'border-pienza-return-south':edge==='-border-pienza-return-south'?'-border-pienza-entry-south':edge),
 'Borderlands en de Toscaanse lus in tegenrichting, met de vloeiende zuidelijke aansluitingen.');

point('greenfell','Greenfell · klim','hill-gate','hill-summit','Greenfell voet','Greenfell top',['greenfell-climb'],'climb');
point('stelvio','Stelvio · klim','stelvio-gate','stelvio-pass','Stelvio voet','Stelvio pas',['stelvio-ai-climb'],'climb');
point('mountain-death','Mountain of Death · klim','mountain-death-a','mountain-death-b','Mountain of Death voet','Mountain of Death top',['mountain-death-native-ascent'],'climb');
point('coast-pine','Kust naar Pine Hollow','coast-start','pine-trailhead','Kust','Pine Hollow',coast);
point('coast-greenfell','Kust naar Greenfell','coast-start','hill-summit','Kust','Greenfell top',['coast-west','-hill-to-bay','greenfell-climb']);
point('pine-stelvio','Pine Hollow naar Stelvio','pine-trailhead','stelvio-pass','Pine Hollow','Stelvio pas',['pine-trailhead-to-hill',...toStelvio]);
point('greenfell-stelvio','Greenfell naar Stelvio','hill-summit','stelvio-pass','Greenfell top','Stelvio pas',['greenfell-descent',...toStelvio]);
point('stelvio-coast','Stelvio naar de kust · via de dalweg','stelvio-pass','coast-start','Stelvio pas','Kust',
 ['stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-gate-to-hill',
  '-pine-trailhead-to-hill','-east-bay-to-pine-trailhead','-coast-east','bay-to-coast-start'],'point-to-point','mountain');
point('greenfell-valley','Greenfell naar Alpine Valley','hill-summit','alpine-valley-b','Greenfell top','Alpine Valley noord',['greenfell-valley-link','valley-link-to-a','alpine-valley-native-a-b']);
point('valley-leckhampton','Alpine Valley naar Leckhampton','alpine-valley-b','leckhampton-b','Alpine Valley noord','Leckhampton oost',['valley-north-leck-link','leckhampton-native-a-b']);
point('death-stelvio','Mountain of Death naar Stelvio','mountain-death-b','stelvio-pass','Mountain of Death top','Stelvio pas',
 ['mountain-death-native-descent','death-c-to-fork','-track-to-death-fork','-alpine-fork-to-track','alpine-junction-to-stelvio-gate','stelvio-ai-climb']);
point('leuven-flanders','Leuven naar Vlaanderen','leuven-city-start','tuesday-flanders-start','Leuven','Vlaanderen',
 ['leuven-to-tuesday-flanders','tuesday-flanders-access']);
point('flanders-border','Vlaanderen naar Borderlands','tuesday-flanders-start','tuesday-border-finish','Vlaanderen','Borderlands finish',
 [...flandersToBorder,'tuesday-border-route']);
point('border-pienza','Borderlands naar Pienza','tuesday-border-start','pienza-finish','Borderlands','Pienza finish',borderToPienza);
point('leuven-border','Leuven naar Borderlands','leuven-city-start','tuesday-border-finish','Leuven','Borderlands finish',
 ['leuven-to-tuesday-flanders','tuesday-flanders-to-border','flanders-ridge-to-border-start','tuesday-border-route']);
point('leuven-pienza','Leuven naar Pienza','leuven-city-start','pienza-finish','Leuven','Pienza finish',
 ['leuven-to-tuesday-flanders','tuesday-flanders-to-border','flanders-ridge-to-border-start',...borderToPienza]);
point('bay-pienza','Baai naar Pienza','bay-junction','pienza-finish','Baai','Pienza finish',['bay-to-pienza-high','pienza-route']);
point('stelvio-pienza','Stelvio naar Pienza','stelvio-pass','pienza-finish','Stelvio pas','Pienza finish',
 ['-stelvio-ai-climb','-alpine-junction-to-stelvio-gate','-coast-to-track','bay-to-pienza-high','pienza-route']);
export const SCENIC_WORLD_CIRCUITS=Object.freeze(circuits);
export const SCENIC_WORLD_POINTS=Object.freeze(points);
