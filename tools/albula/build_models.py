"""Generate original, scale-modelled Albula scenery. Run with Blender:
blender -b -P tools/albula/build_models.py -- --output assets/landscape-objects/models
The railway vehicles are inspired by RhB metre-gauge stock. Livery and geometry
are authored here; no commercial mesh or logo is embedded.
"""
import argparse
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector


def material(name, color, metallic=0, roughness=.6):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    return m


def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for m in bpy.data.meshes:
        if not m.users:
            bpy.data.meshes.remove(m)


def finish(o, name, mat, bevel=0):
    o.name = name
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new('Rounded edges', 'BEVEL')
        b.width = bevel
        b.segments = 2
        n = o.modifiers.new('Corner normals', 'WEIGHTED_NORMAL')
        n.keep_sharp = True
    return o


def cube(name, center, size, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, name, mat, bevel)


def cylinder(name, center, radius, depth, axis, mat, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=center)
    o = bpy.context.object
    o.rotation_euler = Vector(axis).to_track_quat('Z', 'Y').to_euler()
    return finish(o, name, mat)


def rod(name, a, b, radius, mat):
    a, b = Vector(a), Vector(b)
    return cylinder(name, (a+b)/2, radius, (b-a).length, b-a, mat, 8)


def mesh(name, verts, faces, mat, bevel=0):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    return finish(o, name, mat, bevel)


def export(path):
    bpy.ops.object.select_all(action='SELECT')
    # Bake bevels and combine by material to keep the runtime draw calls small.
    bpy.ops.object.convert(target='MESH')
    groups={}
    for obj in bpy.context.selected_objects:
        if obj.type=='MESH' and obj.data.materials:
            groups.setdefault(obj.data.materials[0].name,[]).append(obj)
    for objects in groups.values():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1:
            bpy.ops.object.join()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_apply=True, export_materials='EXPORT')


def train_body(length, red, roof, glass, metal, dark, trim, lamp, locomotive):
    half = length/2
    # Each cross section has a rounded shoulder and a slightly narrower nose.
    sections = [(-half, .95, 3.35), (-half+.35, 1.28, 3.70),
                (-half+1.15, 1.325, 3.76), (half-1.15, 1.325, 3.76),
                (half-.35, 1.28, 3.70), (half, .95, 3.35)]
    verts, faces = [], []
    for x, w, top in sections:
        verts.extend([(x,-w,.93),(x,w,.93),(x,w,top-.30),(x,w-.22,top),
                      (x,-w+.22,top),(x,-w,top-.30)])
    for i in range(len(sections)-1):
        for j in range(6):
            a, b = i*6+j, i*6+(j+1)%6
            faces.append((a,b,b+6,a+6))
    faces += [tuple(reversed(range(6))), tuple(range(30,36))]
    mesh('Painted body', verts, faces, red, .045)
    cube('Underframe', (0,0,.92), (length-.8,2.28,.28), dark, .08)
    cube('Roof', (0,0,3.68), (length-1.05,2.22,.21), roof, .12)
    for side in (-1, 1):
        y = side*1.335
        cube('Lower silver stripe', (0,y,1.30), (length-1.7,.025,.085), trim, .01)
        cube('Roof gutter', (0,y,3.40), (length-1.4,.035,.065), trim, .01)
        if locomotive:
            for x in (-half+1.25, half-1.25):
                cube('Cab window frame', (x,y,2.96), (1.1,.07,.87), dark, .08)
                cube('Cab glazing', (x,y+side*.041,2.98), (.93,.025,.69), glass, .055)
            for x in [-4.6,-2.8,-1,1,2.8,4.6]:
                cube('Vent frame', (x,y,2.55), (1.30,.045,1.12), dark, .045)
                for k in range(7):
                    cube('Cooling louvre', (x,y+side*.031,2.10+k*.145), (1.18,.025,.035), metal)
            for x in (-half+2.1,half-2.1):
                rod('Handrail',(x,y+side*.06,1.55),(x,y+side*.06,2.50),.035,trim)
        else:
            for x in [(-half+2.0)+i*(length-4)/8 for i in range(9)]:
                cube('Window surround', (x,y,2.86), (1.27,.065,.88), dark, .075)
                cube('Passenger glazing', (x,y+side*.04,2.88), (1.10,.025,.72), glass, .06)
            for x in (-half+.85,half-.85):
                cube('Passenger door', (x,y,2.12), (.70,.06,2.08), trim, .045)
                cube('Door glass', (x,y+side*.037,2.75), (.47,.022,.62), glass, .035)
    for end in (-1,1):
        x=end*(half+.014)
        cube('Front window frame',(x,0,2.91),(.055,1.62,.76),dark,.07)
        for side in (-1,1):
            cube('Front windscreen',(x+end*.031,side*.405,2.94),(.025,.69,.61),glass,.035)
            cylinder('Headlamp housing',(x+end*.026,side*.63,1.85),.16,.07,(1,0,0),dark)
            cylinder('Headlamp',(x+end*.07,side*.63,1.85),.105,.075,(1,0,0),lamp)
        cylinder('Upper lamp',(x+end*.03,0,3.36),.10,.07,(1,0,0),lamp)
        cube('Coupler',(x+end*.28,0,.78),(.60,.28,.20),metal,.04)
        cube('Buffer beam',(x,0,1.03),(.13,1.78,.23),dark,.04)
    # Two four-wheel bogies on a 1 m gauge.
    for center in (-half+2.9, half-2.9):
        cube('Bogie frame',(center,0,.60),(2.65,1.42,.27),dark,.07)
        for x in (center-.86,center+.86):
            cylinder('Axle',(x,0,.44),.10,1.24,(0,1,0),metal)
            for side in (-1,1):
                cylinder('Steel wheel',(x,side*.51,.44),.43,.14,(0,1,0),dark,20)
                cylinder('Wheel hub',(x,side*.60,.44),.19,.06,(0,1,0),metal,16)
        for side in (-1,1):
            cube('Bogie suspension',(center,side*.79,.62),(1.2,.19,.23),metal,.045)


def models(out):
    red=material('RhB-inspired red enamel',(.64,.025,.025),.24,.32)
    roof=material('Graphite roof',(.105,.12,.13),.44,.52)
    glass=material('Blue-grey safety glazing',(.055,.105,.14),.45,.19)
    metal=material('Weathered steel',(.19,.21,.21),.68,.46)
    dark=material('Rubber and dark steel',(.026,.032,.035),.27,.68)
    trim=material('Pale silver trim',(.68,.69,.64),.55,.37)
    lamp=material('Warm lamp glass',(.95,.83,.57),.22,.24)
    reset()
    train_body(16,red,roof,glass,metal,dark,trim,lamp,True)
    for x in (-4.2,4.2):
        for y in (-.48,.48):
            cylinder('Ceramic insulator',(x,y,3.91),.13,.25,(0,0,1),trim)
        # One raised diamond pantograph, one folded collector.
        top=4.75 if x<0 else 4.04
        for y in (-.36,.36):
            for a,b in [((x-.65,y,3.99),(x+.10,y,(top+3.99)/2)),
                        ((x+.10,y,(top+3.99)/2),(x-.30,y,top))]:
                if (Vector(b)-Vector(a)).length>.01: rod('Pantograph arm',a,b,.034,metal)
        cube('Contact strip',(x-.30,0,top),(.15,1.75,.08),dark,.025)
    export(out/'alpine-rhb-locomotive.glb')
    reset()
    train_body(17.2,red,roof,glass,metal,dark,trim,lamp,False)
    for x in (-4,0,4):
        cube('Roof equipment',(x,0,3.83),(1.2,.95,.18),roof,.07)
    export(out/'alpine-rhb-coach.glb')


def gabled_roof(name, x, y, z, length, width, rise, mat):
    a, b = length/2, width/2
    v=[(x-a,y-b,z),(x+a,y-b,z),(x+a,y+b,z),(x-a,y+b,z),
       (x-a,y,z+rise),(x+a,y,z+rise)]
    return mesh(name,v,[(0,1,5,4),(3,4,5,2),(0,4,3),(1,2,5),(0,3,2,1)],mat,.03)


def roof_slates(length, width, eave, rise, shades):
    # Continuous meshes of staggered stone shingles, with small gaps at joints.
    for shade, mat in enumerate(shades):
        vertices, faces = [], []
        for side in (-1, 1):
            for row in range(10):
                outer = width/2 * (1-row/10)
                inner = width/2 * (1-(row+1)/10)
                for col in range(19):
                    left = max(-length/2, -length/2+(col-(row%2)*.5)*length/18)
                    right = min(length/2, -length/2+(col+1-(row%2)*.5)*length/18)
                    if right-left < .04 or (col*13+row*7+side)%3 != shade:
                        continue
                    a, b = left+.008, right-.008
                    ya, yb = side*(outer-.012), side*(inner+.012)
                    za = eave+rise*(1-abs(ya)/(width/2))+.055
                    zb = eave+rise*(1-abs(yb)/(width/2))+.034
                    n=len(vertices)
                    vertices.extend([(a,ya,za),(b,ya,za),(b,yb,zb),(a,yb,zb)])
                    faces.append((n,n+1,n+2,n+3) if side<0 else (n+3,n+2,n+1,n))
        if vertices:
            mesh('Stone roof shingles',vertices,faces,mat)


def facade_ornament(side, x0, x1, z, mat):
    # A shallow, painted sgraffito frieze on the plaster.
    vertices, faces = [], []
    y=side*4.105
    for i in range(24):
        x=x0+(x1-x0)*i/24
        dx=(x1-x0)/24
        n=len(vertices)
        vertices.extend([(x,y,z),(x+dx*.5,y,z+.13),(x+dx,y,z),(x+dx*.5,y,z-.13)])
        faces.append((n,n+1,n+2,n+3))
    mesh('Sgraffito diamond frieze',vertices,faces,mat)


def landmarks(out):
    plaster=material('Warm lime plaster',(.79,.73,.60),0,.91)
    stone=material('Local stone',(.31,.28,.24),0,.96)
    roof=material('Dark stone roof',(.17,.18,.18),.08,.88)
    wood=material('Weathered larch',(.26,.13,.065),0,.9)
    glass=material('Recessed glazing',(.055,.10,.12),.3,.28)
    trim=material('Lime window surrounds',(.88,.81,.65),0,.85)
    shutter=material('Painted larch shutters',(.12,.22,.17),0,.83)
    pigment=material('Ochre sgraffito',(.39,.29,.17),0,.94)
    slate=[material('Slate course '+str(i),c,0,.92) for i,c in enumerate(
      [(.15,.16,.15),(.19,.20,.18),(.23,.23,.20)])]
    reset()
    # Engadine building study. Real placement and footprint are supplied by OSM.
    cube('Stone plinth',(0,0,.22),(11.3,8.2,.44),stone,.08)
    cube('Plaster walls',(0,0,3.1),(11,8,5.8),plaster,.09)
    gabled_roof('Pitched stone roof',0,0,5.95,12,9.1,3.15,roof)
    roof_slates(12,9.1,5.95,3.15,slate)
    cube('Chimney',(3,.9,8.4),(.7,.65,1.9),stone,.06)
    cube('Chimney cap',(3,.9,9.36),(.94,.89,.16),roof,.045)
    cube('Ridge coping',(0,0,9.14),(12.1,.20,.14),roof,.025)
    for s in (-1,1):
        for x in (-4,-1.4,1.4,4):
            for z in (2.05,4.55):
                cube('Deep window surround',(x,s*4.04,z),(1.12,.12,1.38),trim,.06)
                cube('Window',(x,s*4.12,z),(.78,.08,1.04),glass,.03)
                cube('Mullion',(x,s*4.17,z),(.055,.055,1.03),wood)
                cube('Transom',(x,s*4.17,z+.1),(.78,.055,.045),wood)
                cube('Stone sill',(x,s*4.19,z-.70),(1.24,.34,.12),stone,.035)
                for wing in (-1,1):
                    cube('Open shutter',(x+wing*.81,s*4.08,z),(.36,.10,1.25),shutter,.025)
                    for k in range(5):
                        cube('Shutter louvre',(x+wing*.81,s*4.145,z-.45+k*.22),
                             (.30,.04,.035),wood)
        cube('Entrance surround',(0,s*4.06,1.30),(1.72,.16,2.60),trim,.06)
        cube('Entrance',(0,s*4.17,1.19),(1.35,.15,2.35),wood,.06)
        cube('Door handle',(.43,s*4.28,1.14),(.09,.08,.23),roof,.025)
        for z in (3.17,5.53):
            cube('Painted horizontal border',(0,s*4.06,z),(10.9,.09,.08),pigment)
            facade_ornament(s,-5.3,5.3,z+.19,pigment)
        cube('Eaves beam',(0,s*4.21,5.89),(11.8,.26,.22),wood,.025)
    for side in (-1,1):
        for y in (-2.25,2.25):
            for z in (2.05,4.55):
                cube('Gable window surround',(side*5.52,y,z),(.13,1.02,1.32),trim,.04)
                cube('Gable glazing',(side*5.61,y,z),(.07,.74,1.03),glass,.02)
        cylinder('Gable round surround',(side*5.57,0,7.05),.47,.12,(1,0,0),trim,20)
        cylinder('Gable round glazing',(side*5.65,0,7.05),.31,.10,(1,0,0),glass,20)
    export(out/'engadine-house.glb')
    reset()
    cube('Nave',(0,0,3.9),(14,7,7.8),plaster,.09)
    gabled_roof('Nave roof',0,0,7.7,14.7,7.8,3.1,roof)
    cube('Tower',(-6.3,0,6.3),(3.5,3.6,12.6),plaster,.08)
    for s in (-1,1):
        cube('Belfry opening',(-6.3,s*1.82,10.8),(1.05,.08,1.85),dark:=material('Belfry shadow',(.045,.044,.04)))
        for x in (-3,1,5):
            cube('Nave window',(x,s*3.52,4.7),(.85,.08,2.3),glass,.05)
    bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=2.8,radius2=.04,depth=5.1,location=(-6.3,0,15.1),rotation=(0,0,math.pi/4))
    finish(bpy.context.object,'Pointed tower roof',roof)
    rod('Cross upright',(-6.3,0,17.4),(-6.3,0,18.5),.055,stone)
    rod('Crossbar',(-6.3,-.4,18.1),(-6.3,.4,18.1),.05,stone)
    export(out/'alpine-church.glb')


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--output',type=Path,required=True)
    argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    output=args.parse_args(argv).output
    output.mkdir(parents=True,exist_ok=True)
    models(output)
    landmarks(output)
