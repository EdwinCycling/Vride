"""Blender 5.2, from repository root: blender -b --factory-startup -P tools/grow-flora.py"""
from pathlib import Path
from math import sin, cos, tau, pi
from random import Random
from mathutils import Vector
import bpy
import struct, sys

# Species, mature height, spread, clear stem fraction, taper, branch habit, colour.
plants = [
 ('spruce',18,7,.13,1.05,-.18,'48714a'),('pine',16,9,.49,.64,.19,'63884b'),
 ('larch',19,7,.24,.89,-.06,'96ac44'),('fir',17,7,.09,.75,.03,'39735b'),
 ('cedar',14,11,.27,.54,.07,'62857c'),('cypress',12,2.4,.05,.33,.56,'456a37'),
 ('oak',13,12,.26,.56,.27,'698638'),('birch',14,6,.29,.82,-.26,'9ebf4f'),
 ('poplar',20,5,.16,.51,.73,'7e9c41'),('willow',10,10,.21,.65,-.88,'8ca34e'),
 ('beech',15,11,.21,.72,.24,'537b31'),('maple',12,9,.32,.61,.33,'98a13a'),
 ('alder',12,7,.22,.96,.16,'517f3b'),('ash',15,10,.36,.53,.42,'829b45'),
 ('chestnut',12,11,.19,.48,.16,'426e2e'),('plane',15,12,.37,.45,.32,'749349'),
 ('hawthorn',2.4,2.7,.04,.68,.26,'73923c'),('juniper',1.8,1.4,.02,.72,.57,'537468'),
 ('hazel',3.3,3.8,.07,.45,.54,'88a039'),('elder',3.0,3.9,.05,.76,.14,'5d803d'),
 ('broom',1.45,1.55,.03,.81,.62,'93a536'),('dogwood',2.0,2.4,.10,.55,.42,'935237'),
 ('blackthorn',2.3,3.2,.03,.36,.31,'406740'),('rhododendron',1.4,2.1,.02,.54,.08,'315c3c'),
 ('dwarf-pine',1.35,3.1,.04,.89,.09,'375b37')]
grasses=[('fescue',.46,.58,82,.27,'78904b'),('ryegrass',.52,.38,93,.14,'709737'),
 ('marram',.84,.85,72,.19,'b5a960'),('tufted-hairgrass',.92,.74,105,.43,'809449'),
 ('cocksfoot',.74,.64,62,.32,'8da34d')]
bpy.ops.wm.read_factory_settings(use_empty=True)
def plant_material(label, texture=None):
    material=bpy.data.materials.new(label)
    material.use_nodes=True
    nodes=material.node_tree.nodes
    link=material.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.94
    tint=nodes.new('ShaderNodeVertexColor')
    tint.layer_name='tint'
    tint.location=(-650,0)
    if texture:
        image=nodes.new('ShaderNodeTexImage')
        image.location=(-650,340)
        image.image=bpy.data.images.load(str(Path('assets',texture).resolve()))
        image.image.pack()
        mix=nodes.new('ShaderNodeMixRGB')
        mix.location=(-290,240)
        mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=.58
        link(image.outputs['Color'],mix.inputs[1])
        link(tint.outputs['Color'],mix.inputs[2])
        link(mix.outputs[0],shader.inputs['Base Color'])
        link(image.outputs['Alpha'],shader.inputs['Alpha'])
    else:
        link(tint.outputs['Color'],shader.inputs['Base Color'])
    return material

bark_material=plant_material('Bark','verge-bark.jpg')
needle_material=plant_material('Needles','near-tree-pine-spray.png')
leaf_material=plant_material('Leaves','near-tree-broadleaf-spray.png')
grass_material=plant_material('Blades')
V=Vector
up=V((0,0,1))
def direction(a):
    return V((cos(a),sin(a),0))
def color(hexcode):
    return tuple(bytes.fromhex(hexcode))
def quad(dst,points,tone,light=1):
    dst.append((points,[min(255,round(c*light)) for c in tone]))
def stem(a,b,r,s):
    axis=(b-a).normalized()
    # Overlap neighbouring rings even when the taper changes polygon count.
    a=a-axis*r*.27 if a.z>0 else a
    b=b+axis*s*.27
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    sides=6 if r>H*.011 else 4
    def normal(j):
        return u*cos(tau*j/sides)+v*sin(tau*j/sides)
    for j in range(sides):
        p,q=normal(j),normal(j+1)
        quad(wood,[a+p*r,a+q*r,b+q*s,b+p*s],(240,230,212) if name=='birch' else (161,142,119))
def spray(c,d,size,angle,light):
    x=direction(angle)*size
    y=(up*.82+d*.58)*size
    quad(leaves,[c-x-y,c+x-y,c+x+y,c-x+y],tone,light)
def tree():
    bush=index>=16
    conifer=index<6 or name in ('juniper','dwarf-pine')
    levels=9 if bush else (19 if name=='cypress' else 14)
    def spine(t):
        return V((.024*W*sin(t*4),.022*W*sin(t*7),H*t))
    for j in range(10):
        stem(spine(j/10),spine((j+1)/10),W*.029*(1-j*.092),W*.029*(1-(j+1)*.092))
    for j in range(levels):
        t=j/levels
        base=spine(clear+(1-clear)*t*.97)
        radius=W*.44*((1-t)**taper if conifer else (.36+.64*sin(pi*(.17+.81*t))**taper))
        if not conifer:
            radius*=1-.56*t**3
        for k in range(4 if conifer else 3):
            a=2.4*j+k*tau/(4 if conifer else 3)+rnd()*.32
            d=direction(a)
            reach=radius*(.78+.29*rnd())
            elbow=base+reach*(d*.5+up*(.32 if not conifer else habit*.45))
            tip=base+reach*(d+up*(habit if conifer else max(0,habit)*.42+.18))
            if name=='poplar':tip.z+=H*.12*(1-t)
            stem(base,elbow,W*.012,W*.007)
            stem(elbow,tip,W*.007,W*.002)
            for n in range(3):
                root=elbow.lerp(tip,n/2)
                side=direction(a+(-1 if n%2 else 1)*.95)
                end=root+side*reach*.24+up*reach*habit*.29
                stem(root,end,W*.004,W*.0006)
                size=(.125 if conifer else .165)*W*(1-.46*t if conifer else 1)
                if name=='poplar':size*=1.24
                if name=='cypress':size*=1.72
                for m in range(5 if bush else 10):
                    ang=rnd()*tau
                    center=root.lerp(end,rnd())+direction(ang)*size*rnd()+up*(rnd()-.49)*size*1.6
                    if name in ('willow','birch'):center.z-=rnd()*reach*abs(habit)*.72
                    if name=='cedar':center.z=root.z+(rnd()-.5)*size*.52
                    center.z=max(size*.86,center.z)
                    spray(center,side,size*(.58+.46*rnd()),rnd()*tau,.69+.26*center.z/H+.28*rnd())
                if name in ('broom','elder','hawthorn','rhododendron') and n==2:
                    bloom={'broom':(255,199,24),'elder':(255,246,209),'hawthorn':(247,220,217),'rhododendron':(248,100,168)}[name]
                    for _ in range(4):
                        p=center+direction(a)*size*.75+direction(rnd()*tau)*size*.3
                        u=direction(a+1.57)*size*.16
                        v=up*size*.14
                        quad(leaves,[p-u-v,p+u-v,p+u+v,p-u+v],bloom)
    for i in range(50):
        spray(spine(.88+.10*rnd()),direction(i),W*.074,i,.85+.4*rnd())
def grass():
    for i in range(count):
        d=direction(rnd()*tau)
        x=V((-d.y,d.x,0))*W*(.008+.015*rnd())
        foot=d*W*.14*rnd()
        height=H*(.4+.6*rnd())
        lean=W*(.1+.44*rnd())
        def p(t):
            return foot+d*(lean*t*t)+up*height*(t-bend*t**3)
        for j in range(4):
            t=j/4
            a,b=p(t),p(t+.25)
            quad(leaves,[a-x*(1-t),a+x*(1-t),b+x*(.78-t),b-x*(.78-t)],tone,.51+.74*t+.27*rnd())
        if i%7==0:
            end=foot+up*height+d*lean*.26
            quad(leaves,[foot-x*.1,foot+x*.1,end+x*.1,end-x*.1],tone)
            for j in range(6):
                a=end-up*H*.022*j
                b=a+up*.047*H+x*(-1)**j
                quad(leaves,[a-x*.39,a+x*.39,b+x*.14,b-x*.14],(201,173,97))
def export(part,quads):
    mesh=bpy.data.meshes.new(name+'-'+part)
    mesh.from_pydata([p for points,_ in quads for p in points],[],[(i,i+1,i+2,i+3) for i in range(0,len(quads)*4,4)])
    mesh.update()
    mesh.materials.append(bark_material if part=='wood' else grass_material if index>=25
                          else needle_material if index<6 or index in (17,24) else leaf_material)
    obj=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=((index%6)*16,(index//6)*17,0)
    uv=mesh.uv_layers.new()
    data=mesh.color_attributes.new(name='tint',type='BYTE_COLOR',domain='POINT')
    stream.write(struct.pack('<I',len(quads)))
    for i,v in enumerate(mesh.vertices):
        u,w=((0,0),(1,0),(1,1),(0,1))[i%4]
        uv.data[i].uv=(u,w)
        rgb=quads[i//4][1]
        data.data[i].color_srgb=tuple(c/255 for c in rgb)+(1,)
        x,y,z=v.co
        stream.write(struct.pack('<hhhBBB',round(x*1000),round(z*1000),round(-y*1000),*rgb))
understory_only='--understory-only' in sys.argv
groups=[('understory',plants[16:]+grasses,'assets/flora-understory.bin')] if understory_only else [
    ('trees',plants[:16],'assets/flora-trees.bin'),('understory',plants[16:]+grasses,'../understory.bin')]
for group,rows,path in groups:
    with open(path,'wb') as stream:
        for i,row in enumerate(rows):
            index=i+(0 if group=='trees' else 16)
            rnd=Random(43+index).random
            wood,leaves=[],[]
            if index<25:
                name,H,W,clear,taper,habit,hexcode=row
                tone=color(hexcode)
                tree()
            else:
                name,H,W,count,bend,hexcode=row
                tone=color(hexcode)
                grass()
            export('wood',wood)
            export('foliage',leaves)
            print(name,len(wood),len(leaves))
if not understory_only:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path('../Vride-flora.blend').resolve()),compress=True)
