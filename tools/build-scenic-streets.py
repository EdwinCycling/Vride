"""Build original street-level scenery for the scenic loops with Blender."""
import importlib.util, math, random, sys
from pathlib import Path
import bpy
base_path=Path(__file__).with_name('build-scenic-landmarks.py')
spec=importlib.util.spec_from_file_location('scenic_base',base_path)
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
B=base.Batch

def label(b,word,x,y,z,width,material):
    curve=bpy.data.curves.new('Lettering','FONT');curve.body=word;curve.size=1
    curve.extrude=.006;curve.bevel_depth=.002;curve.bevel_resolution=1
    obj=bpy.data.objects.new('Lettering',curve);bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update();ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=ev.to_mesh()
    if mesh.vertices:
        low=min(v.co.x for v in mesh.vertices);high=max(v.co.x for v in mesh.vertices)
        scale=width/max(.01,high-low)
        verts=[(x+(v.co.x-(low+high)*.5)*scale,y-v.co.z*scale,z+v.co.y*scale) for v in mesh.vertices]
        b.mesh(material,verts,[tuple(p.vertices) for p in mesh.polygons])
    ev.to_mesh_clear();bpy.data.objects.remove(obj,do_unlink=True);bpy.data.curves.remove(curve)

def canopy(b,x,y,z,w,d,m,trim):
    b.mesh(m,[(x-w/2,y,z+.38),(x+w/2,y,z+.38),(x+w/2,y-d,z),(x-w/2,y-d,z)],[(0,1,2,3)])
    b.box(trim,x,y-d,z-.14,w,.12,.19)
    for dx in (-w*.43,w*.43):
        b.rod('steel',(x+dx,y-.02,z-.72),(x+dx,y-d+.05,z-.08),.035,.035,6)

def neon_street(variant):
    b=B();rng=random.Random(301+variant)
    b.box('steel',0,0,-.40,21,8.5,.85)
    sections=[(-6.7,6.6,6.9),(-.1,6.6,8.1),(6.7,6.6,7.3)]
    names=[('NOVA','ARCADE','METRO'),('ORBIT','LUMEN','NIGHT MARKET'),('PULSE','SKY BAR','STATION')][variant]
    tones=[('cyan','pink','lime'),('pink','cyan','warm'),('lime','pink','cyan')][variant]
    for j,(x,w,h) in enumerate(sections):
        y=-3.8+(j%2)*.24;tone=tones[j]
        b.box('nightglass',x,0,.4,w-.10,7.3,h)
        b.box('steel',x,0,h+.25,w+.12,7.8,.22)
        b.box('roof',x,0,h+.48,w-.24,7.3,.33)
        # Recessed glazing and a glazed double door with metal handles.
        for dx in (-2.15,0,2.15):
            b.box('glass',x+dx,y-.02,.72,1.90,.12,3.18)
            for sx in (-.96,.96):b.box('steel',x+dx+sx,y-.12,.64,.075,.16,3.38)
            b.box('steel',x+dx,y-.13,2.70,1.92,.14,.065)
            if dx==0:
                b.box('steel',x,y-.14,.68,.07,.17,3.26)
                for k in (-.19,.19):b.rod('bronze',(x+k,y-.25,1.54),(x+k,y-.25,2.02),.027,.027,6)
            else:
                b.box('warm',x+dx,y-.095,1.05,1.58,.04,.16)
        b.box('steel',x,y-.14,4.0,w-.12,.32,.20)
        canopy(b,x,y-.12,4.35,w-.22,1.15,'roof',tone)
        b.box('nightglass',x,y-.06,4.85,w-.42,.20,1.48)
        label(b,names[j],x,y-.20,5.08,w*.76,tone)
        b.box(tone,x,y-.16,6.38,w-.42,.14,.10)
        if h>7:
            for k in range(6):
                xx=x-w*.40+k*w*.16
                b.box('steel',xx,y-.08,6.62,.06,.24,h-6.40)
        # Roof plant and ventilation louvers, with different placement per bay.
        b.box('steel',x+rng.uniform(-1,1),.7,h+.78,1.9,1.5,.68)
        for k in range(5):b.box('roof',x-.75+k*.36,.7,h+1.47,.14,1.35,.04)
        for dx in (-w*.47,w*.47):
            b.box('steel',x+dx,y-.03,.45,.14,.23,h-.25)
            b.box(tone,x+dx,y-.17,.75,.035,.07,3.02)
    return b

def crown_street(variant):
    b=B()
    names=[('RIVER BOOKS','CAFE','STATIONERY'),('GALLERY','RIVER CAFE','STUDIO'),('TEA ROOM','BOOKSHOP','BAKERY')][variant]
    for j,x in enumerate((-7,0,7)):
        h=[10.2,12.7,10.8][(j+variant)%3];w=6.85;y=-3.80
        b.box('limestone',x,0,-.38,w,8,.95)
        b.box('lightstone' if (j+variant)%2 else 'limestone',x,0,.58,w,7.4,h)
        for z in (3.85,6.75,h+.36):
            b.box('lightstone',x,0,z,w+.14,7.65,.18)
        b.roof('roof',x,0,h+.6,w+.6,8.1,2.8)
        b.box('limestone',x+w*.31,.8,h+1.1,.65,.85,1.65)
        # Shop entrances, framed glass and projecting stone sills.
        b.box('darkwood',x,y-.04,.64,1.12,.16,2.52)
        b.box('glass',x,y-.15,1.28,.78,.08,1.67)
        b.rod('bronze',(x+.37,y-.23,1.37),(x+.37,y-.23,1.78),.025,.025,6)
        for dx in (-2.23,2.23):
            b.box('darkwood',x+dx,y-.04,.93,1.85,.16,2.22)
            b.box('warm',x+dx,y-.14,1.17,1.57,.10,1.72)
            b.box('timber',x+dx,y-.22,2.00,1.63,.08,.07)
            b.box('lightstone',x+dx,y-.21,.85,1.95,.38,.16)
        b.box('darkwood',x,y-.15,3.24,w-.34,.24,.63)
        label(b,names[j],x,y-.29,3.38,w*.72,'gold')
        canopy(b,x,y-.14,4.13,w-.3,.75,'tile','bronze')
        for z in (4.62,7.48,10.25):
            if z+1.7>h+.52:continue
            for dx in (-2.05,0,2.05):
                b.box('limestone',x+dx,y-.02,z-.12,1.55,.18,1.95)
                b.box('glass',x+dx,y-.14,z+.04,1.17,.10,1.62)
                b.box('lightstone',x+dx,y-.22,z-.19,1.69,.42,.18)
                b.box('lightstone',x+dx,y-.22,z+1.68,1.61,.26,.16)
                b.box('darkwood',x+dx,y-.22,z+.82,1.17,.09,.07)
                b.box('darkwood',x+dx,y-.22,z+.06,.055,.09,1.61)
        for dx in (-w*.48,w*.48):
            b.box('lightstone',x+dx,y-.03,.62,.20,.25,h-.08)
    return b

if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True);base.init()
    for i,name in enumerate(('neonarcade','neonmarket','neonhall')):base.export(name,neon_street(i))
    for i,name in enumerate(('crownterrace','crowncorner','crownshops')):base.export(name,crown_street(i))