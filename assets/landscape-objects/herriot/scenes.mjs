// Each entry is [local asset ID, x, z, yaw, y, optional fixed variant].
const market=(type,x,z)=>[['stall',x,z],...Array.from({length:4},(_,j)=>[type[j%type.length],x-.949+j*.627,z+.249,0,.974])];
export const scenes={
 pub:[['drovers',0,0],['pubSign',-5.67,4.676,-Math.PI/2,2.369],['bench',-3.54,4.63],['flowerbox',-2.541,4.29,0,.757],['flowerbox',2.541,4.29,0,.757],['table',4.72,6.51],['table',-4.477,6.68],['conversation',1.64,5.87]],
 surgery:[['skeldale',0,0],['gardenGate',0,7.46],['wallLow',-4.78,7.46],['wallLow',4.78,7.46],['pot',-1.42,4.45],['drive',-7.82,2.83],['setts',-8.42,-3.17],['bag',1.11,4.52]],
 square:[['grocer',-10.61,0,0,0,0],['baker',-3.78,0,0,0,1],['cycles',3.37,0,0,0,2],['store',10.71,0,0,0,3],
   ['tower',-6.64,-6.85],['lamp',-13.88,5.16],['lamp',13.43,5.11],['postbox',1.19,4.11],
   ...market(['greens','fruit'],-9,7),...market(['bread','cheese'],-3.75,7.66),...market(['eggs','wool'],8.68,6.91),
   ['marketPeople',1.14,7.16],['carrier',5.14,4.18,-1.47],['shopkeeper',-8.67,5.93],['basket',-7.29,7.43],
   ...Array.from({length:5},(_,j)=>['setts',(j-2)*6,6,0,-.013])],
 yard:[['farmhouse',0,-6.2],['barn',-10.37,1.22,1.571],['byre',9.75,-.81,-1.571],['fold',9.5,8,-1.571],['gate',0,10.43],
   ['wallLow',-5.98,10.43],['wallLow',5.98,10.43],['barrow',-5.58,4.19,.26],['hay',-5.464,-1.81],['milkDelivery',3.62,9.52],['call',1.8,3.8],['tractor',-3.85,7.72,.47]],
 estate:[['hall',0,0],['estateGate',0,24],['wallHigh',-6.65,24],['wallHigh',6.65,24],
   ['drive',0,10.37],['drive',0,16.37],['drive',0,22.37],['barn',17.5,3.11,-.52],
   ['oak',-10,15],['beech',11,17],['ash',-16,3.3]],
 isolatedInn:[['moorInn',0,0],['wallLow',-5.22,9.09],['wallLow',5.22,9.09],['wallLow',8.95,4.79,1.571],['bench',-3.45,4.41]],
 conversation:[['visitor',-.59,0,1.18],['resident',.59,0,-1.08]],
 call:[['friesian',-.64,0,.34],['vet',.49,.62,-1.78],['farmwife',1.64,-.42,-.57]],
 repair:[['wallLow',0,0],['farmer',0,.675,3.1416],['boulder',1.15,.88]],
 flock:[['swaledale',-1.4,-.92,.68],['lamb',-.32,-.21,.62],['sheep',1.22,-1.18,-.79],['swaledale',1.54,1.07,-1.16],['sheep',-1.23,1.34,.96],['collie',0,4.1,1.57]],
 produce:[...market(['fruit','greens'],0,0),['shopkeeper',0,-.99],['crate',1.727,0],['sack',1.98,.6]],
 milkDelivery:[['farmer',0,0],['churn',-.38,.45],['churn',.38,.45]],
 marketPeople:[['resident',-.78,.35,1.49],['visitor',.73,.3,-1.25],['farmwife',0,-.63,.19]],
 wagon:[['cart',0,0],['horse',0,2.19]],
 riverbank:[['bank',0,0],['fern',-1.17,-.46],['fern',1.79,-.56],['shrub',.48,-.861]]
};
