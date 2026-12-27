# Verge materials at graphics detail 90–100

Poly Haven assets are CC0 under https://polyhaven.com/license. Vride serves local copies only. No runtime third-party calls.

- https://polyhaven.com/a/grass_medium_01 — 1K glTF, source MD5 28dd8247f3faa749bf87a0b84be01e7e
- https://polyhaven.com/a/shrub_01 — 1K glTF, source MD5 4ac1312e5ea687b321b78382f5f209c8
- https://polyhaven.com/a/shrub_02 — 1K glTF, source MD5 8f7254d279c0c49c0b3edfe260aa5c86
- https://polyhaven.com/a/pine_bark — 1K diffuse JPG, source MD5 7bb38cccfc647aeaf2f5b6488c815e75
- https://polyhaven.com/a/rock_face_03 — 1K OpenGL normal JPG, source MD5 cbd30858439ece391480c5e67e09de89, used with the existing diffuse.

The three transparent WebP plant textures are offline Blender 5.2.2 Cycles renders. To regenerate, place each 1K model and its original textures and binary in ../source-<asset>/ with the glTF named <asset>.gltf. Run blender -b --factory-startup --python-exit-code 1 -P tools/bake-verge.py from the repository root. Keep source downloads outside the public site. The animal patterns are procedural. The ride is rendered in 3D.
