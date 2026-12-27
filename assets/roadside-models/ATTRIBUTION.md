# Roadside human assets
The glTF toeschouwer uses the MakeHuman core body mesh, modified and animated for vRide.
Original mesh: https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj
Core asset license: https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md (CC0 1.0).
Credit: MakeHuman Community/Data Collection AB and contributors.

The bottle handoff model (bidonaanreiker) is adapted from Microsoft Rocketbox Female_Adult_01 (Copyright (c) 2020 Microsoft), with vRide handoff and facial animation. See MICROSOFT-ROCKETBOX-LICENSE.md for the full MIT terms, also embedded in the GLB.
Source: https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Avatars/Adults/Female_Adult_01

## Supporters along the route

fan-0.glb through fan-7.glb use [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets/Avatars), Copyright (c) 2020 Microsoft Corporation.
The original meshes, rigs and colour maps are distributed under the [MIT license](MICROSOFT-ROCKETBOX-LICENSE.md).
Vride uses Blender to pose the figures, bake the movement into morph targets and reduce textures. No facial capture is used.

In output order the sources are Adults/Female_Adult_04, Adults/Female_Adult_12,
Adults/Female_Adult_15, Children/Female_Child_01, Adults/Male_Adult_06,
Adults/Male_Adult_12, Adults/Male_Adult_16 and Children/Male_Child_02.
To rebuild, collect the non-facial FBX from each Export folder and the original
*_color.tga maps from each Textures folder together in one local directory.
Run `blender -b --factory-startup --python-exit-code 1 -P tools/sculpt-supporters.py -- <directory>` with Blender 5.2.
