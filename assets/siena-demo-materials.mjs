// Shared existing textures/plant packs, loaded only when the Siena demo mounts.
export async function loadSienaDemoMaterials(T){
 const textureLoader=new T.TextureLoader(),names={asphalt:'asphalt_02_diff_2k.jpg',asphaltNormal:'asphalt_02_nor_gl_2k.jpg',ground:'leafy_grass_diff_2k.jpg',groundNormal:'leafy_grass_nor_gl_1k.jpg',leaf:'near-tree-broadleaf-spray.png'},roadMaps={};
 const textureTasks=Object.entries(names).map(async([key,name])=>{try{const t=await textureLoader.loadAsync(new URL('./'+name,import.meta.url).href);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;if(!key.endsWith('Normal'))t.colorSpace=T.SRGBColorSpace;roadMaps[key]=t;}catch{/* existing material fallback */}});
 const bytes=async name=>{try{const r=await fetch(new URL('./'+name,import.meta.url));if(r.ok)return r.arrayBuffer();}catch{}return null;};const [floraBytes,underBytes]=await Promise.all([bytes('flora-trees.bin'),bytes('flora-understory.bin'),...textureTasks]);return {floraBytes,underBytes,roadMaps,dispose(){for(const t of Object.values(roadMaps))t.dispose();}};
}
