# Near pine sprig texture — source and derivation

- Author/model: Rico Cilliers (modeling) and Rob Tuytel (photography), **Pine Sapling Small**.
- Official source: https://polyhaven.com/a/pine_sapling_small ; license CC0 (https://polyhaven.com/license).
- Source files manifest: https://api.polyhaven.com/files/pine_sapling_small.
- 1K glTF MD5 237a7672645631550ae571743aa9f55b; source binary MD5 76dd1802d8de128c812f2e124a258b35; twig diffuse 1K MD5 dacc918bb421968e9ccc1956d78a2dbe; twig normal 1K MD5 eebc5a81f8f6231d8e18ec4ad7292798.
- Derivation: Blender 5.2.2 imports the original 1K glTF. The original source variant pine_sapling_small_b is isolated; whole connected needle/branch components are selected by center within local y>=.03, .20<=z<=.65, abs(x)<=.23 metres. The retained 42,819 source triangles are rendered CPU/offline as a transparent 512x512 RGBA orthographic twig spray, retaining the original UVs and original photographed materials. The large source mesh is **not** shipped.
- The shipped derived texture is used exclusively on many small branch-local curved spray meshes attached around the 3D trunk/branches, not on crossed full-tree impostors. Existing far tree appearances and low graphics quality remain unchanged.
