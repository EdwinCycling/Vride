// A matched derived CC0 scan pair. Never mix old diffuse and new normal on failure.
export const SIM_ASPHALT_AGGREGATE=Object.freeze(['assets/sim-asphalt-clean_diff_2k.jpg','assets/sim-asphalt-clean_nor_gl_2k.jpg']);
export async function loadSimAsphaltAggregate(enabled,load,readable){
 if(!enabled)return null;
 try{
  const [diffuse,normal]=await Promise.all(SIM_ASPHALT_AGGREGATE.map(path=>load(path)));
  return diffuse&&normal&&readable(diffuse)&&readable(normal)?{diffuse,normal}:null;
 }catch{return null;}
}
