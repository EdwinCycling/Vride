// Adapted from SleutelStad dist/canal-house-kit.js @ 81117bea (MIT, Edwin).
// See leuven-streets/SLEUTELSTAD-LICENSE.txt. Same normalized upper façade crowns.
export const GABLE_PROFILES=Object.freeze({
 trapgevel:[[-.5,0],[-.5,.20],[-.40,.20],[-.40,.42],[-.30,.42],[-.30,.65],[-.20,.65],[-.20,.88],[-.10,.88],[-.10,1],[.10,1],[.10,.88],[.20,.88],[.20,.65],[.30,.65],[.30,.42],[.40,.42],[.40,.20],[.50,.20],[.50,0]],
 halsgevel:[[-.5,0],[-.5,.20],[-.38,.22],[-.29,.29],[-.22,.44],[-.22,.78],[-.16,.85],[0,1],[.16,.85],[.22,.78],[.22,.44],[.29,.29],[.38,.22],[.5,.20],[.5,0]],
 klokgevel:[[-.5,0],[-.5,.14],[-.42,.19],[-.34,.27],[-.30,.40],[-.28,.55],[-.24,.68],[-.18,.78],[-.10,.84],[0,1],[.10,.84],[.18,.78],[.24,.68],[.28,.55],[.30,.40],[.34,.27],[.42,.19],[.5,.14],[.5,0]],
 tuitgevel:[[-.5,0],[-.5,.1],[-.11,.82],[-.11,1],[.11,1],[.11,.82],[.50,.1],[.50,0]],
 lijstgevel:[[-.5,0],[-.5,1],[.5,1],[.5,0]],
});
const TYPES=[
 {profile:'trapgevel',roof:'dakpannen',rise:1.75,stories:2,width:5.25,vary:.34,door:.27,upper:[-.25,0,.25],lower:[-.24,0]},
 {profile:'halsgevel',roof:'mansarde',rise:1.76,stories:2,width:4.7,vary:.3,door:-.28,upper:[-.19,.20],lower:[.01,.26]},
 {profile:'klokgevel',roof:'dakpannen',rise:1.62,stories:2,width:5.65,vary:.37,door:.24,upper:[-.27,0,.27],lower:[-.29,-.03]},
 {profile:'tuitgevel',roof:'dakpannen',rise:1.4,stories:1,width:5.4,vary:.48,door:0,upper:[],lower:[-.31,.31]},
 {profile:'lijstgevel',roof:'platdak',rise:.37,stories:2,width:6.42,vary:.42,door:-.3,upper:[-.31,-.1,.12,.33],lower:[-.02,.27]},
 {profile:'tuitgevel',roof:'mansarde',rise:1.25,stories:1,width:5.1,vary:.38,door:.29,upper:[],lower:[-.27,-.015]},
];
const SEQUENCE=[0,3,1,1,1,4,5,2,0,4,3,2,2,5,0,3,4,1];
export function leuvenHouseDesign(lot,span,verge,{secondary=false}={}){
 const index=((lot+span*7+(verge<0?5:0))%SEQUENCE.length+SEQUENCE.length)%SEQUENCE.length;
 const pick=secondary?[5,0,3][((lot%3)+3)%3]:SEQUENCE[index];
 const base=TYPES[pick],varied=((lot*13+span*7+verge*3)%9+9)%9/8-.5;
 // Three consecutive same-profile townhouses are intentional; outside that
 // short row the sequence changes silhouette, roof or storey count.
 const row=!secondary&&index>=2&&index<=4;
 const width=base.width+base.vary*(row?0:varied);
 return {...base,door:secondary?0:base.door,
  lower:secondary?[-.29,.29]:base.lower,width,
  height:base.stories===1?2.85+(row?0:varied*.28):4.72+(row?0:varied*.46)+(pick===0?.37:0), row};
}

