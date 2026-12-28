"""Build original Vride scenic landmarks and vegetation as compact, Y-up glTF assets.
Run Blender in background with --python tools/build-scenic-landmarks.py -- assets/scenic-loops
No external models, textures or network access are used.
"""
import bpy, math, random, os, sys
from mathutils import Vector
from math import sin, cos, pi
OUT = sys.argv[sys.argv.index('--')+1]
os.makedirs(OUT, exist_ok=True)
rng = random.Random(46281)
materials = {}
def mat(name, color, rough=.78, emission=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough
    if emission:
        p.inputs['Emission Color'].default_value=(*color,1)
        p.inputs['Emission Strength'].default_value=emission
    materials[name]=m
def init():
    materials.clear()
    for n,c,r,e in [
      ('limestone',(.48,.40,.29),.9,0),('lightstone',(.69,.61,.45),.87,0),
      ('timber',(.16,.073,.035),.86,0),('darkwood',(.065,.039,.022),.9,0),
      ('roof',(.14,.20,.22),.7,0),('tile',(.29,.095,.044),.8,0),
      ('snow',(.82,.89,.92),.94,0),('glass',(.12,.28,.32),.25,0),
      ('warm',(.95,.60,.24),.4,.45),('cyan',(.015,.66,1.0),.35,3.8),
      ('pink',(1.0,.016,.27),.35,3.4),('lime',(.12,1.0,.25),.4,2.7),
      ('nightglass',(.025,.038,.065),.27,0),('bronze',(.37,.23,.105),.6,0),
      ('steel',(.24,.29,.30),.5,0),('redrock',(.47,.19,.085),.95,0),
      ('sandrock',(.67,.34,.15),.95,0),('rockdark',(.31,.12,.065),.96,0),
      ('pine0',(.052,.15,.074),.97,0),('pine1',(.078,.22,.11),.96,0),
      ('leaf0',(.13,.29,.12),.96,0),('leaf1',(.23,.39,.17),.95,0),
      ('blossom0',(.78,.32,.49),.93,0),('blossom1',(.96,.61,.70),.94,0),
      ('palm',(.18,.36,.15),.95,0),('flower',(.57,.30,.67),.9,0)
      ,('lacquer',(.67,.105,.035),.61,0),('vermilion',(.88,.22,.055),.63,0),
      ('gold',(.70,.43,.13),.34,0),('tilelight',(.22,.29,.28),.72,0)
    ]: mat(n,c,r,e)
class Batch:
    def __init__(self): self.parts={}
    def mesh(self, material, verts, faces):
        v,f=self.parts.setdefault(material,([],[])); off=len(v)
        v.extend(verts); f.extend([tuple(off+i for i in face) for face in faces])
    def box(self,m,x,y,z,w,d,h):
        # Chamfered corners and a small top bevel catch light at real-world scale.
        b=min(w,d,h)*.035; vs=[]
        for zz,sh in [(z,0),(z+h-b,0),(z+h,b)]:
            X=w/2-sh; Y=d/2-sh; c=min(b*2,X*.25,Y*.25)
            vs.extend([(x+u,y+v,zz) for u,v in [(-X+c,-Y),(X-c,-Y),(X,-Y+c),(X,Y-c),(X-c,Y),(-X+c,Y),(-X,Y-c),(-X,-Y+c)]])
        fs=[tuple(range(7,-1,-1)),tuple(range(16,24))]
        for k in (0,8):
            fs.extend([(k+i,k+(i+1)%8,k+(i+1)%8+8,k+i+8) for i in range(8)])
        self.mesh(m,vs,fs)
    def rod(self,m,a,b,r1,r2=None,n=7):
        a,b=Vector(a),Vector(b); axis=(b-a).normalized()
        if not axis.length: return
        ref=Vector((0,0,1)) if abs(axis.z)<.90 else Vector((1,0,0))
        u=axis.cross(ref).normalized(); v=axis.cross(u).normalized()
        r2=r1 if r2 is None else r2
        verts=[tuple(p+r*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n))) for p,r in [(a,r1),(b,r2)] for i in range(n)]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
        faces.extend([(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
        self.mesh(m,verts,faces)
    def blob(self,m,x,y,z,rx,ry,rz,seed=0,n=12,rings=7,rough=.12):
        rr=random.Random(seed); verts=[]
        for j in range(rings+1):
            t=pi*j/rings
            for i in range(n):
                a=2*pi*i/n; r=1+rr.uniform(-rough,rough)*sin(t)
                verts.append((x+rx*sin(t)*cos(a)*r,y+ry*sin(t)*sin(a)*r,z+rz*cos(t)*(1+rr.uniform(-rough,rough)*.3)))
        faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(rings) for i in range(n)]
        self.mesh(m,verts,faces)
    def roof(self,m,x,y,z,w,d,h):
        verts=[(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y+d/2,z),(x-w/2,y+d/2,z),
               (x-w/2,y,z+h),(x+w/2,y,z+h)]
        self.mesh(m,verts,[(0,1,5,4),(3,4,5,2),(0,4,3),(1,2,5),(0,3,2,1)])
    def oval(self,m,x,y,z,rx,ry,h,n=24):
        verts=[(x+rx*cos(2*pi*i/n),y+ry*sin(2*pi*i/n),zz) for zz in (z,z+h) for i in range(n)]
        self.mesh(m,verts,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
    def hip(self,m,x,y,z,w,d,h):
        verts=[]
        for k,sc in enumerate((1,.88,.58,.12)):
            zz=z+h*(0,.15,.55,1)[k]
            for i,(u,v) in enumerate([(-1,-1),(0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0)]):
                verts.append((x+u*w*.5*sc,y+v*d*.5*sc,zz+(h*.12 if i%2==0 and k==0 else 0)))
        self.mesh(m,verts,[(k*8+i,k*8+(i+1)%8,(k+1)*8+(i+1)%8,(k+1)*8+i) for k in range(3) for i in range(8)]+[tuple(range(24,32))])
def pine(b,x,y,z=0,scale=1):
    b.rod('timber',(x,y,z-.3),(x,y,z+10*scale),.30*scale,.08*scale)
    for k in range(6):
        h=(2.4+k*1.35)*scale; rad=(3.1-k*.42)*scale
        verts=[]
        for j in range(3):
            for i in range(11):
                a=2*pi*i/11+k*.59; r=rad*(1,.62,.06)[j]*(1+.17*sin(i*3.1+k))
                verts.append((x+r*cos(a),y+r*sin(a),z+h+(0,1.15,2.7)[j]*scale+(.20*scale*sin(i*2.7) if j==0 else 0)))
        b.mesh('pine'+str(k%2),verts,[(j*11+i,j*11+(i+1)%11,(j+1)*11+(i+1)%11,(j+1)*11+i) for j in range(2) for i in range(11)])
        # Individual sprays break the regular outline of the branch whorls.
        for branch in range(5):
            a=2*pi*branch/5+k*1.1; u=Vector((cos(a),sin(a),0)); v=Vector((-sin(a),cos(a),0))
            root=Vector((x,y,z+h+.30*scale)); tip=root+u*(rad*1.17)+Vector((0,0,-.17*scale))
            mid=root+u*(rad*.67)+Vector((0,0,.60*scale))
            verts=[tuple(root),tuple(mid-v*(rad*.30)),tuple(mid+Vector((0,0,.65*scale))),tuple(mid+v*(rad*.30)),tuple(tip)]
            b.mesh('pine'+str((k+branch)%2),verts,[(0,1,2),(0,2,3),(1,4,2),(2,4,3),(0,3,4,1)])
def deciduous(b,x,y,z=0,scale=1,flower=False,seed=0):
    r=random.Random(seed); b.rod('timber',(x,y,z-.4),(x,y,z+5.7*scale),.40*scale,.15*scale)
    for i in range(7):
        a=i*2*pi/7; rad=(1.1+r.random()*1.5)*scale
        xx=x+cos(a)*rad; yy=y+sin(a)*rad; zz=z+(5.2+r.random()*2.2)*scale
        b.rod('timber',(x,y,z+3.1*scale),(xx,yy,zz),.17*scale,.07*scale,5)
        tone='blossom' if flower else 'leaf'
        # Overlapping branch crowns and individual leaf sprays break up the silhouette.
        for j in range(5):
            aa=j*2*pi/5+i; dx=cos(aa)*1.12*scale;dy=sin(aa)*1.12*scale
            cx,cy,cz=xx+dx,yy+dy,zz+(r.random()-.45)*1.05*scale
            b.blob(tone+str((i+j)%2),cx,cy,cz,1.20*scale,1.18*scale,1.03*scale,seed+i*7+j,8,4,.34)
            for k in range(6):
                a2=r.random()*2*pi; px=cx+cos(a2)*1.05*scale;py=cy+sin(a2)*1.05*scale
                pz=cz+(r.random()-.4)*1.3*scale; t=.26*scale
                b.mesh(tone+str(k%2),[(px-t,py,pz),(px,py-t*.55,pz+t*.35),(px+t,py,pz+.06),(px,py+t*.55,pz+t*.35)],[(0,1,2),(0,2,3)])
    b.blob('blossom1' if flower else 'leaf1',x,y,z+8*scale,2*scale,2*scale,1.5*scale,seed+20,10,5,.18)
def palm(b,x,y,z=0,scale=1):
    for i in range(5):
        a=(x+sin(i*.28)*.75*scale,y,z+i*1.9*scale)
        c=(x+sin((i+1)*.28)*.75*scale,y,z+(i+1)*1.9*scale)
        b.rod('timber',a,c,(.32-i*.026)*scale,(.30-i*.026)*scale,8)
    x+=sin(1.4)*.75*scale; z+=9.5*scale
    for i in range(12):
        a=i*2*pi/12; u=Vector((cos(a),sin(a),0)); v=Vector((-sin(a),cos(a),0))
        verts=[]
        for j in range(6):
            t=j/5; p=Vector((x,y,z))+u*(4.4*scale*t)+Vector((0,0,scale*(2*sin(pi*t)-1.2*t)))
            w=scale*.65*sin(pi*t)**.65
            verts.extend([tuple(p-v*w),tuple(p+Vector((0,0,.13*scale))),tuple(p+v*w)])
        b.mesh('palm',verts,[(j*3+k,j*3+k+1,(j+1)*3+k+1,(j+1)*3+k) for j in range(5) for k in range(2)])
def chalet(b,x,y,z,w=12,d=9,h=6,snow=False):
    b.box('limestone',x,y,z-.5,w+1,d+1,1.3); b.box('lightstone',x,y,z+.7,w,d,h)
    b.box('timber',x,y,z+h*.66,w+.15,d+.15,.23)
    # Exposed framing, balcony and eaves.
    for side in (-1,1):
        for dx in (-w*.46,0,w*.46):
            b.box('timber',x+dx,y+side*(d/2+.055),z+.8,.20,.20,h-.3)
        b.box('timber',x,y+side*(d/2+.05),z+h*.87,w+.2,.22,.20)
    b.box('timber',x,y-d/2-.65,z+h*.68,w*.84,1.45,.23)
    b.box('darkwood',x,y-d/2-1.30,z+h*.68+.85,w*.84,.14,.15)
    for dx in range(9):
        b.box('timber',x+(dx/8-.5)*w*.82,y-d/2-1.3,z+h*.68+.2,.10,.12,.8)
    b.roof('tile',x,y,z+h+.65,w+1.6,d+1.8,h*.62)
    if snow: b.roof('snow',x,y,z+h+.93,w+1.6,d+1.8,h*.62)
    b.box('limestone',x+w*.28,y+d*.12,z+h+1,1.1,1.1,h*.68)
    b.box('darkwood',x,y-d/2-.055,z+.7,1.15,.18,2.4)
    for side in (-1,1):
        for j in range(3):
            xx=x+(j-1)*w*.29
            b.box('timber',xx,y+side*(d/2+.03),z+2.1,1.45,.18,1.65)
            b.box('warm',xx,y+side*(d/2+.14),z+2.3,1.08,.12,1.28)
            b.box('timber',xx,y+side*(d/2+.23),z+2.85,1.2,.09,.10)
def arch(b,span=80,height=38,material='sandrock',seed=1):
    r=random.Random(seed); verts=[]; n=24; steps=76
    for j in range(steps+1):
        a=pi*j/steps; x=span*.5*cos(a)+2.4*sin(2*a); z=height*sin(a)**.78
        dx=-span*.5*sin(a)+4.8*cos(2*a); dz=height*.78*max(.001,sin(a))**(-.22)*cos(a)
        mag=math.hypot(dx,dz); nx=-dz/mag; nz=dx/mag
        rad=(4.5+7*abs(cos(a))**3)*(1+.15*sin(7*a+.5)+.07*sin(17*a))
        for i in range(n):
            t=2*pi*i/n
            rr=rad*(1+.10*sin(3*t+5*a)+.065*sin(7*t-11*a)+.035*sin(11*t+22*a))
            verts.append((x+nx*cos(t)*rr,sin(t)*rr*.85,z+nz*cos(t)*rr))
    b.mesh(material,verts,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
                           for j in range(steps) for i in range(n)])

def cliff(b,x,y,rx,ry,h,seed):
    r=random.Random(seed); phase=r.random()*6; n=40; levels=19; verts=[]
    for j in range(levels+1):
        t=j/levels
        taper=1.0-.38*t+.23*(1-t)**5-.16*t**10
        ledge=1+.025*sin(t*47+phase)+.014*sin(t*93)
        for i in range(n):
            a=2*pi*i/n
            flute=1+.14*sin(5*a+phase)+.09*sin(11*a-2*t)+.06*sin(17*a+3*t)
            f=taper*ledge*flute
            verts.append((x+rx*f*cos(a)+t*t*rx*.15,y+ry*f*sin(a),
                          h*t+(sin(3*a+phase)*1.5+sin(7*a)*.75)*t))
    for j in range(levels):
        tone='redrock' if j%7 not in (0,1) else 'sandrock'
        b.mesh(tone,verts,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n)])
    b.mesh('redrock',verts[-n:],[tuple(range(n))])

def cactus(b):
    def stem(x,y,z,h,rad):
        n=24;vs=[]
        for zz,rr in [(z,rad*.85),(z+h*.12,rad),(z+h*.86,rad*.92),(z+h*.97,rad*.45),(z+h,rad*.03)]:
            for i in range(n):
                a=2*pi*i/n;v=rr*(1+.13*cos(12*a))
                vs.append((x+v*cos(a),y+v*sin(a),zz))
        b.mesh('palm',vs,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(4) for i in range(n)])
    stem(0,0,-.2,3.8,.34)
    for side,z,h in [(-1,1.35,1.5),(1,1.9,1.25)]:
        b.rod('palm',(0,0,z),(side*.85,0,z+.32),.20,.17,12)
        stem(side*.85,0,z+.25,h,.18)

def tower(b,x,y,h,m='lightstone'):
    b.box(m,x,y,0,12,12,3); b.box(m,x,y,3,9,9,h-7)
    for z in range(7,int(h-9),4):
        for dx in (-2.4,0,2.4): b.box('glass',x+dx,y-4.55,z,.85,.18,2.3)
    b.box('limestone',x,y,h-4,10.3,10.3,1.1)
    b.hip('roof',x,y,h-3,11,11,8)
    b.rod('steel',(x,y,h+4),(x,y,h+8),.24,.04)

def curved_eaves(b,x,y,z,w,d,h):
    # Concave tiled roof with raised corners, a deep fascia and raised hip ridges.
    n=48; verts=[]
    for j in range(7):
        t=j/6; sc=1-.91*t
        for i in range(n):
            a=2*pi*i/n; u,v=cos(a),sin(a); q=max(abs(u),abs(v))
            u/=q;v/=q
            corner=(abs(u*v))**6
            verts.append((x+u*w*.5*sc,y+v*d*.5*sc,z+h*t**1.55+h*.17*corner*(1-t)**3))
    b.mesh('roof',verts,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(6) for i in range(n)])
    for i in range(n):
        p,q=verts[i],verts[(i+1)%n]
        b.rod('darkwood',(p[0],p[1],p[2]-.16),(q[0],q[1],q[2]-.16),.14,.14,5)
        if i%2==0:
            for j in range(6):
                a,c=verts[j*n+i],verts[(j+1)*n+i]
                b.rod('tilelight',a,c,.065,.060,5)
    b.box('roof',x,y,z+h-.03,w*.11,d*.11,.23)

def torii(b):
    # Independent road gate. The inner span and height leave the road clear.
    for x in (-5.25,5.25):
        b.box('limestone',x,0,-.55,1.22,1.22,.9)
        b.rod('darkwood',(x,0,.15),(x,0,1.1),.47,.45,14)
        b.rod('lacquer',(x,0,.9),(x*.95,0,7.45),.38,.29,14)
        b.rod('gold',(x,0,1.12),(x,0,1.22),.46,.46,14)
    b.box('lacquer',0,0,5.90,13.2,.56,.47)
    b.box('vermilion',0,0,7.06,14.4,.70,.42)
    b.box('darkwood',0,0,7.48,14.8,.82,.22)
    for side in (-1,1):
        b.rod('darkwood',(side*7.1,0,7.56),(side*8.15,0,7.90),.43,.30,8)
    b.box('gold',0,-.32,6.35,.72,.10,.65)
    b.box('darkwood',0,-.39,6.42,.51,.08,.51)
    for x in (-3.5,3.5):b.box('lacquer',x,0,6.36,.22,.32,.72)

def clock_face(b,x,y,z,r):
    # Face lies in the X/Z plane and points toward the road.
    b.rod('bronze',(x,y+.12,z),(x,y-.12,z),r*1.14,r*1.14,40)
    b.rod('lightstone',(x,y-.13,z),(x,y-.18,z),r,r,40)
    for i in range(60):
        a=2*pi*i/60; outer=r*.89; inner=r*(.69 if i%5==0 else .81)
        b.rod('darkwood',(x+inner*sin(a),y-.20,z+inner*cos(a)),
              (x+outer*sin(a),y-.20,z+outer*cos(a)),r*(.028 if i%5==0 else .012),n=5)
    for a,l in [(pi*.34,r*.70),(pi*1.68,r*.51)]:
        b.rod('darkwood',(x,y-.25,z),(x+l*sin(a),y-.25,z+l*cos(a)),r*.045,r*.024,6)
    b.rod('gold',(x,y-.26,z),(x,y-.32,z),r*.09,r*.09,12)
def neon_tower(b,x,y,w,d,h,col):
    # Rounded glass towers with deep floor slabs, illuminated fins and crowns.
    rx,ry=w*.5,d*.5
    b.oval('steel',x,y,-.4,rx+1.1,ry+1.1,2.1,24)
    b.oval('nightglass',x,y,1.7,rx,ry,h-1.7,32)
    for z in range(4,int(h)-2,4):
        b.oval('roof',x,y,z-.27,rx+.28,ry+.28,.35,24)
        b.oval(col,x,y,z+.08,rx+.31,ry+.31,.13,24)
    # Individual glazed offices provide scale and an irregular pattern of light.
    for z in range(5,int(h)-2,4):
        for i in range(32):
            a=2*pi*(i+.10)/32;dtheta=2*pi*.68/32
            r=random.Random(int(z*71+i*13+x*31))
            if r.random()<.30: continue
            tone=col if r.random()<.22 else ('warm' if r.random()<.62 else 'glass')
            pts=[(x+(rx+.045)*cos(t),y+(ry+.045)*sin(t),zz) for zz in (z+.20,z+2.55) for t in (a,a+dtheta)]
            b.mesh(tone,pts,[(0,1,3,2)])
    for i in range(16):
        a=2*pi*i/16;xx=x+(rx+.10)*cos(a);yy=y+(ry+.10)*sin(a)
        b.rod('steel',(xx,yy,2),(xx,yy,h),.11,.11,5)
        if i%3==0: b.rod(col,(xx,yy,2.2),(xx,yy,h-1),.072,.072,5)
    b.oval('steel',x,y,h,rx+.7,ry+.7,.7,24)
    b.oval(col,x,y,h+.65,rx+.75,ry+.75,.20,24)
    b.oval('roof',x,y,h+.85,rx*.62,ry*.62,2.0,20)
    b.rod('steel',(x,y,h+2),(x,y,h+6),.17,.06,6)
    # Recessed lobby and a luminous entrance canopy.
    b.box('steel',x,y-ry-.2,.4,w*.48,2.8,.4)
    b.box(col,x,y-ry-.9,3.8,w*.50,3.1,.20)

def export(name,b):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
    for key,(verts,faces) in b.parts.items():
        mesh=bpy.data.meshes.new(name+'_'+key); mesh.from_pydata(verts,[],faces); mesh.materials.append(materials[key]); mesh.update()
        if key.startswith(('pine','leaf','blossom','palm','redrock','sandrock','rockdark')):
            for polygon in mesh.polygons: polygon.use_smooth=True
        obj=bpy.data.objects.new(name+'_'+key,mesh); bpy.context.collection.objects.link(obj)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,name+'.glb'),export_format='GLB',export_apply=True)
def snowridge():
    b=Batch()
    for i,(x,y) in enumerate([(-44,-6),(-25,7),(-4,-5),(18,9),(42,-2),(-17,29),(12,32)]):
        chalet(b,x,y,0,11+(i%3)*1.6,8,5+(i%2),True)
    b.box('lightstone',0,19,0,10,10,11); b.box('limestone',0,19,11,6,6,14)
    b.hip('roof',0,19,25,8,8,10)
    for i in range(12): pine(b,-60+(i%6)*23,43+(i//6)*10,0,.65+(i%3)*.10)
    return b
def mirage():
    b=Batch()
    b.box('lightstone',0,6,0,42,19,5); b.box('tile',0,6,5,45,21,1)
    for i in range(8): b.box('glass',-18+i*5, -3.6,1.1,3.8,.22,2.9)
    b.blob('limestone',0,10,5,13,11,6,13)
    for x in (-30,-24,24,31): palm(b,x,2,0,1.1)
    for x in (-16,16): b.rod('steel',(x,-12,0),(x,-12,10),.28)
    b.box('tile',0,-12,8,37,1.1,4)
    b.box('warm',0,-12.65,8.7,34,.24,2.5)
    # A geometric sun emblem on the sign.
    b.rod('pink',(0,-12.85,9.95),(0,-13.02,9.95),1.0,1.0,16)
    return b
def redstone():
    b=Batch()
    for i,(x,y,rx,ry,h) in enumerate([(-38,5,14,10,40),(-18,10,15,12,52),(4,14,16,11,45),(26,9,13,10,36),(42,3,9,9,24)]):
        cliff(b,x,y,rx,ry,h,71+i*13)
    for i in range(12):
        b.blob('sandrock' if i%2 else 'redrock',-46+i*8,-7+sin(i*2)*4,2,4.7,4.1,3+i%3,61+i,12,6,.25)
    return b
def neon():
    b=Batch()
    for x,y,w,d,h,c in [(-39,12,17,17,43,'cyan'),(-16,17,18,19,61,'pink'),(10,18,19,18,50,'lime'),(35,12,18,17,72,'cyan'),(-31,-8,14,13,25,'pink'),(23,-9,15,12,32,'lime')]:
        neon_tower(b,x,y,w,d,h,c)
    return b
def crown():
    b=Batch()
    for x in (-35,-22,-9,4,17,30):
        b.box('lightstone',x,9,0,12,15,14); b.roof('roof',x,9,14,13,16,5)
        for z in (3,7,11):
            b.box('limestone',x,1.35,z-.32,12.2,.38,.28)
            for dx in (-3.5,0,3.5):
                b.box('limestone',x+dx,1.39,z-.12,1.8,.26,2.4)
                b.box('glass',x+dx,1.22,z+.06,1.36,.18,2.04)
                b.box('lightstone',x+dx,1.10,z+.93,1.48,.13,.12)
                b.box('lightstone',x+dx,1.10,z-.17,1.94,.39,.19)
                b.rod('limestone',(x+dx-.86,1.12,z+2.10),(x+dx,1.12,z+2.73),.15,.12,6)
                b.rod('limestone',(x+dx,1.12,z+2.73),(x+dx+.86,1.12,z+2.10),.12,.15,6)
    tower(b,36,5,39)
    clock_face(b,36,.02,30,2.6)
    # A second, central clock pavilion makes the waterfront skyline legible from the road.
    b.box('limestone',0,-5,0,12,11,2.2)
    b.box('lightstone',0,-5,2.2,9.3,8.7,25)
    for z in (4,8,12,16,20,26):
        b.box('limestone',0,-5,z,10.1,9.4,.42)
        if z<20:
            for dx in (-2.5,0,2.5):
                b.box('glass',dx,-9.41,z+.58,1.13,.19,2.2)
                b.box('lightstone',dx,-9.56,z+1.45,1.30,.16,.13)
    clock_face(b,0,-9.48,23.5,2.65)
    b.hip('roof',0,-5,27.2,11.2,10.7,8.1)
    b.rod('bronze',(0,-5,34.8),(0,-5,37),.19,.035,8)
    # Observation wheel behind the waterfront.
    cx,cy,cz=-38,17,16; R=14
    for i in range(32):
        a=2*pi*i/32; d=2*pi*(i+1)/32
        p=(cx+R*cos(a),cy,cz+R*sin(a)); q=(cx+R*cos(d),cy,cz+R*sin(d))
        b.rod('steel',p,q,.20,.20,5)
        if i%2==0:
            b.rod('lightstone',(cx,cy,cz),p,.075,.075,4); b.box('glass',p[0],p[1],p[2]-.9,1.2,1.2,1.2)
    b.rod('steel',(cx-5,cy,0),(cx,cy,cz),.35)
    b.rod('steel',(cx+5,cy,0),(cx,cy,cz),.35)
    return b
def sakura():
    b=Batch(); b.box('limestone',0,0,-.4,25,22,4.4)
    # Staggered foundation blocks and a timber entrance frame.
    for row in range(5):
        for i in range(10):
            x=-11.2+i*2.35+(row%2)*.7
            b.box('lightstone' if (row+i)%4==0 else 'limestone',x,-11.03,row*.72-.15,2.27,.20,.66)
    b.box('darkwood',0,-11.20,.2,3.1,.24,3.25)
    for x in (-1.68,1.68):b.box('lacquer',x,-11.36,.15,.25,.32,3.55)
    b.box('lacquer',0,-11.36,3.42,3.8,.34,.29)
    for i in range(5):
        w=21-i*3.0; d=18-i*2.5; z=4+i*4.8
        bw,bd=w*.78,d*.78
        b.box('lightstone',0,0,z,bw,bd,3.2)
        b.box('darkwood',0,0,z+.02,bw+.24,bd+.24,.22)
        for side in (-1,1):
            yy=side*(bd/2+.10)
            b.box('timber',0,yy,z+2.5,bw+.3,.23,.20)
            count=max(2,round(bw/2.5))
            for j in range(count):
                x=(j-(count-1)/2)*bw/count
                b.box('darkwood',x,yy,z+.48,bw/count*.61,.18,1.75)
                for k in (-1,0,1):b.box('timber',x+k*bw/count*.15,yy+side*.12,z+.53,.065,.09,1.65)
            b.box('timber',side*(bw/2+.04),0,z+2.55,.20,bd,.18)
        curved_eaves(b,0,0,z+2.9,w+2,d+2,2.7)
    # Paired stone lanterns and a small garden wall beside the castle.
    for x in (-10,-7,7,10):
        b.box('limestone',x,-15,-.3,1.0,1.0,.45)
        b.box('lightstone',x,-15,.15,.42,.42,1.2)
        b.box('warm',x,-15,1.35,.64,.64,.72)
        b.hip('limestone',x,-15,2.03,1.12,1.12,.62)
    for x,y in [(-22,-7),(-18,10),(19,-5),(23,12),(-8,-18),(9,-19)]:
        deciduous(b,x,y,0,.92,True,int(x*x+y*y))
    return b
def azure():
    b=Batch()
    # Open pavilion, curved roof, and a short viewing deck.
    b.box('steel',0,0,-.3,28,17,1.1); b.box('timber',0,0,.8,27,16,.45)
    for x in (-10,0,10):
        for y in (-5,5): b.rod('steel',(x,y,1.2),(x,y,7.2),.24)
    b.hip('roof',0,0,7.1,28,17,4.2)
    for x in (-19,19): palm(b,x,5,0,.88)
    return b
def arches():
    b=Batch(); arch(b,88,43,'sandrock',83)
    for i in range(7):
        b.blob('redrock' if i%2 else 'sandrock',-52+i*17,13,3,8,9,6+(i%3)*3,77+i,12,7,.22)
    return b

def cityblock():
    b=Batch()
    for x,y,w,d,h,c in [(-19,0,13,16,24,'pink'),(-3,4,15,19,37,'cyan'),(14,-2,14,15,27,'lime')]:
        neon_tower(b,x,y,w,d,h,c)
    return b
def cityfront():
    b=Batch()
    b.box('steel',0,0,-.35,21,8.5,.9)
    b.box('nightglass',0,0,.4,20,7.8,7.2)
    b.box('steel',0,0,7.5,21,8.5,.48)
    b.box('roof',0,0,8,19.5,7.3,.7)
    for i in range(7):
        x=-9+i*3
        b.box('steel',x,-4,.5,.18,.28,7)
        if i<6:
            b.box('glass',x+1.5,-4.02,1.05,2.5,.16,3.8)
            b.box('warm' if i%3 else 'pink',x+1.5,-4.15,5.25,2.52,.12,.19)
    b.box('roof',0,-4.4,4.55,20,1.8,.24)
    b.box('cyan',0,-5.30,4.64,19.7,.15,.13)
    for x in (-7,-3,1,5,8):
        b.box('nightglass',x,-4.05,6.0,2.5,.18,1.1)
        b.box('pink' if x<0 else 'lime',x,-4.17,6.4,1.8,.10,.22)
    return b
def stonefront():
    b=Batch()
    for i,x in enumerate((-7,0,7)):
        h=(10,13,11)[i]
        b.box('limestone',x,0,-.3,6.9,8,.95)
        b.box('lightstone' if i!=1 else 'limestone',x,0,.65,6.9,7.5,h)
        b.roof('roof',x,0,h+.5,7.6,8.4,3.2)
        b.box('lightstone',x,-3.85,h-.3,7.15,.42,.42)
        for z in range(3,h-1,3):
            for dx in (-2.05,0,2.05):
                b.box('limestone',x+dx,-3.82,z-.16,1.55,.20,1.98)
                b.box('glass',x+dx,-3.95,z,1.14,.13,1.57)
                b.box('lightstone',x+dx,-4.04,z+.7,1.20,.12,.09)
        b.box('darkwood',x,-3.83,.7,1.45,.18,2.25)
    return b
def stoneblock():
    b=Batch()
    for i,x in enumerate((-18,-6,6,18)):
        h=10+(i%3)*2
        b.box('limestone',x,0,-.4,11.8,13,h)
        b.roof('roof',x,0,h-.3,12.5,14,4)
        for z in range(2,h-1,3):
            for xx in (-3.5,0,3.5):
                b.box('glass',x+xx,-6.55,z,1.1,.20,1.7)
                b.box('lightstone',x+xx,-6.7,z-.22,1.5,.4,.22)
    return b
def village():
    b=Batch()
    chalet(b,-7,0,0,12,9,5.5,True);chalet(b,8,3,0,11,8,5,True)
    return b
def basalt():
    b=Batch()
    for i in range(5):
        b.blob('rockdark' if i%2 else 'steel',sin(i*2.4)*2,cos(i*2.4)*2,1.4,2.4,2.3,2+i%3,48+i,10,6,.30)
    return b
def sandrock():
    b=Batch()
    for i in range(4):
        b.blob('sandrock' if i%2 else 'redrock',sin(i*2.4)*2,cos(i*2.4)*2,1.5,2.5,2.6,2+i%2,68+i,10,6,.28)
    return b

if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); init()
    for name,fn in [('snowridge',snowridge),('mirage',mirage),('redstone',redstone),('neon',neon),('crown',crown),('sakura',sakura),('azure',azure),('arches',arches)]:
        export(name,fn())
    for name,fn in [('pine',lambda b:pine(b,0,0)),('leaf',lambda b:deciduous(b,0,0,seed=15)),
                    ('cherry',lambda b:deciduous(b,0,0,flower=True,seed=32)),('palm',lambda b:palm(b,0,0)),
                    ('rock',lambda b:b.blob('redrock',0,0,2,4,3,4,71,12,7,.28)),('cactus',cactus)]:
        b=Batch();fn(b);export(name,b)

    for name,fn in [('cityblock',cityblock),('cityfront',cityfront),('stonefront',stonefront),('stoneblock',stoneblock),('village',village),('basalt',basalt),('sandrock',sandrock)]:
        export(name,fn())
    b=Batch();torii(b);export('torii',b)
