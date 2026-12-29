"""Build the Ventoux transmitter landmark in a separate Blender process.

TDF describes a square concrete tower and mast 69 m high in total. The
42 m tower and facade details are an interpretive model, fitted to the OSM
footprint by the viewer. Run with Blender in background mode.
"""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
if len(args)!=2: raise SystemExit('Pass output directory and working .blend path after --')
out=Path(args[0]);out.mkdir(parents=True,exist_ok=True)
blend=Path(args[1]);blend.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)

def material(name,color,rough=.8,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    return m

concrete=material('Warm white concrete',(.72,.70,.64))
trim=material('Concrete ledges',(.83,.82,.77))
glass=material('Recessed glazing',(.075,.105,.12),.3,.15)
red=material('Aviation red',(.55,.055,.035),.6,.18)
white=material('Aviation white',(.83,.82,.76),.6,.18)
steel=material('Galvanised steel',(.32,.35,.34),.47,.65)

def cube(name,location,scale,mat,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=location);o=bpy.context.object;o.name=name
    o.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod=o.modifiers.new('Edges','BEVEL');mod.width=bevel;mod.segments=2
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o

def rod(name,a,b,r1,r2,mat,segments=10):
    v=Vector(b)-Vector(a);c=(Vector(a)+Vector(b))*.5
    bpy.ops.mesh.primitive_cone_add(vertices=segments,radius1=r1,radius2=r2,depth=v.length,location=c)
    o=bpy.context.object;o.name=name;o.rotation_euler=v.to_track_quat('Z','Y').to_euler();o.data.materials.append(mat)

cube('Foundation',(0,0,-.55),(7.2,7.1,1.1),concrete,.08)
cube('Concrete shaft',(0,0,20.6),(6.5,6.4,41.2),concrete,.07)
# The lower part of the TDF tower widens into a sloping concrete plinth.
def tapered_plinth():
    vertices=[(sx*w,sy*d,z) for z,w,d in ((0,3.98,3.93),(8.2,3.27,3.22))
              for sy in (-1,1) for sx in (-1,1)]
    faces=[(2,3,1,0),(5,7,6,4),(1,5,4,0),(3,7,5,1),(2,6,7,3),(0,4,6,2)]
    mesh=bpy.data.meshes.new('Tapered plinth');mesh.from_pydata(vertices,[],faces);mesh.update()
    obj=bpy.data.objects.new('Tapered concrete plinth',mesh);bpy.context.collection.objects.link(obj)
    obj.data.materials.append(concrete)
tapered_plinth()
# Small service windows and ledges articulate all four sides of the shaft.
for floor in range(1,13):
    z=floor*3.12
    if floor>2:cube('Floor ledge',(0,0,z),(6.62,6.52,.13),trim,.025)
    if floor<3:continue
    for sign in (-1,1):
        for offset in (-1.68,1.68):
            cube('Window recess',(offset,sign*3.21,z+1.25),(.72,.055,1.30),glass,.02)
            cube('Window recess',(sign*3.26,offset,z+1.25),(.055,.72,1.30),glass,.02)
cube('Roof platform',(0,0,41.6),(7.2,7.1,.8),trim,.08)
for sign in (-1,1):
    cube('Parapet',(0,sign*3.44,42.22),(7.15,.22,.52),concrete,.025)
    cube('Parapet',(sign*3.49,0,42.22),(.22,6.85,.52),concrete,.025)
cube('Mast mounting',(0,0,42.35),(2.3,2.3,.7),steel,.05)
# The conspicuous aviation-coloured cylindrical housing below the aerial is
# wider than the lattice. It is an important silhouette of the Ventoux summit.
rod('Aerial base',(0,0,42.7),(0,0,43.2),1.25,1.25,steel,32)
rod('Red aerial housing',(0,0,43.2),(0,0,48.2),1.52,1.52,red,32)
rod('White aerial housing',(0,0,48.2),(0,0,50.8),1.52,1.52,white,32)
rod('Aerial cap',(0,0,50.8),(0,0,51.25),1.52,.48,white,32)
# Alternating painted lattice sections continue above the housing.
for band in range(6):
    z0=51.25+band*2.94;z1=z0+2.94
    r0=.45*(1-band/7)+.035;r1=.45*(1-(band+1)/7)+.035
    mat=red if band%2==0 else white
    for j in range(4):
        a=math.pi/4+j*math.pi/2;b=math.pi/4+(j+1)*math.pi/2
        p=(math.cos(a)*r0,math.sin(a)*r0,z0);q=(math.cos(a)*r1,math.sin(a)*r1,z1)
        n=(math.cos(b)*r1,math.sin(b)*r1,z1)
        rod('Mast upright',p,q,.055,.043,mat);rod('Mast brace',p,n,.027,.027,mat)
rod('Mast tip',(0,0,68.8),(0,0,69),.045,.025,white)
# The modern summit weather station is mounted on the telecommunications
# tower. Infoclimat describes a sonic anemometer and shielded PT100 probe.
# The roof location and supports below are representative.
rod('Weather instrument support',(2.5,-2.5,42),(2.5,-2.5,44.3),.055,.055,steel)
cube('Instrument mounting plate',(2.5,-2.5,42.15),(.32,.32,.12),steel,.02)
rod('Sonic sensor base',(2.5,-2.5,44.18),(2.5,-2.5,44.38),.14,.11,white)
for i in range(3):
    a=i*math.tau/3;x=2.5+.18*math.cos(a);y=-2.5+.18*math.sin(a)
    rod('Sonic sensor arm',(2.5,-2.5,44.34),(x,y,44.48),.024,.022,steel)
    rod('Sonic transducer',(x,y,44.48),(x,y,44.73),.035,.035,white)
    rod('Sonic transducer head',(x,y,44.73),(x,y,44.79),.045,.045,steel)
rod('Temperature probe support',(-2.3,-2.1,42),(-2.3,-2.1,43.45),.045,.045,steel)
for i in range(8):
    z=43.37+i*.065
    rod('Temperature radiation shield',(-2.3,-2.1,z),(-2.3,-2.1,z+.032),.16,.13,white)
rod('Shield cap',(-2.3,-2.1,43.89),(-2.3,-2.1,43.97),.17,.12,white)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'ventoux-tdf-tower.glb'),export_format='GLB',use_selection=True)
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
