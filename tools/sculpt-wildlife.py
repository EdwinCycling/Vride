"""Run Blender -b --factory-startup -P tools/sculpt-wildlife.py from root."""
import bpy,bmesh
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path
dest=Path("assets/wildlife").resolve()

def piece(name):
    global points, colors, faces, label
    points,colors,faces,label=[],[],[],name

def finish():
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata([(x,-z,y) for x,y,z in points],[],faces)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    col=mesh.color_attributes.new(name='Plumage',type='BYTE_COLOR',domain='POINT')
    for v,c in zip(col.data,colors):v.color_srgb=(*c,1)
    for p in mesh.polygons:p.use_smooth=True
    bpy.context.collection.objects.link(bpy.data.objects.new(label,mesh))

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(dest/(name+'.glb')),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False)

def tube(rows,color,n=10):
    first=len(points)
    for j,(x,y,z,w,h) in enumerate(rows):
        axis=(Vector(rows[min(j+1,len(rows)-1)][:3])-Vector(rows[max(0,j-1)][:3])).normalized()
        a=axis.cross(Vector((1,0,0) if label=='Horns' else (0,1,0))).normalized()
        b=axis.cross(a).normalized()
        for k in range(n):
            angle=2*pi*k/n
            points.append(tuple(Vector((x,y,z))+a*cos(angle)*w+b*sin(angle)*h))
            c=color(j,k) if callable(color) else color
            colors.append(tuple(((c>>s)&255)/255 for s in (16,8,0)))
            if j:
                i=first+j*n+k
                nxt=first+j*n+(k+1)%n
                faces.append((i-n,nxt-n,nxt,i))
    faces.append(tuple(range(first,first+n)))
    faces.append(tuple(range(len(points)-n,len(points))))

bpy.ops.wm.read_factory_settings(use_empty=True)
piece('Horns')
for s in [-1,1]:
    rows=[]
    for i in range(61):
        t=i/60
        a=t*1.98
        r=(.051*(1-t)**.68+.003)*(1+.13*cos(t*32*pi))
        rows.append((s*(.057+.185*sin(a*.74)),.101+.419*sin(a),.059-.44*(1-cos(a)),r,r*.87))
    tube(rows,lambda j,k:0x594334 if j%4 else 0x957958,12)
tube([(0,-.126,.21,.054,.042),(0,-.206,.201,.045,.029),(0,-.286,.155,.007,.006)],0x382a21,12)
finish()
export('ibex-horns')

for gull in (True,False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    piece('Breast')
    back,breast,tip,neck=(0x9dabbb,0xf5f2e7,0x232938,0xfaf7eb) if gull else (0x4c382a,0x67503a,0x261f20,0xa37a48)
    tube([(0,.02,-.26,.012,.014),(0,0,-.18,.062,.060),(0,-.012,-.08,.100,.095),
          (0,-.022,.025,.113,.113),(0,-.015,.13,.097,.104),(0,.012,.205,.068,.068),
          (0,.032,.285,.06,.062),(0,.035,.329,.027,.039)],lambda j,k:neck if j>=5 else breast if k<8 else back,16)
    tube([(0,.034,.318,.041,.032),(0,.031,.376,.027,.023),(0,.02,.409,.013,.018),
          (0,.014 if gull else -.016,.431 if gull else .407,.003,.003)],0xe5ac36)
    for s in [-1,1]:
        tube([(s*.052,.05,.282,.011,.011),(s*.062,.05,.282,.009,.009)],0x151415)
        for k in range(5):
            f=s*(k+.5)/5
            tube([(f*.035,0,-.135,.018,.009),(f*.10,.025,-.304,.026,.008),
                  (f*.14,.047,-.432+.042*abs(f),.015,.004)],lambda j,k:tip if j==2 else back,6)
    finish()
    for s in [-1,1]:
        piece('Port' if s<0 else 'Starboard')
        tube([(s*x,y,z,w,h) for x,y,z,w,h in [(.048,0,.022,.132,.068),(.24,.047,.045,.147,.05),
             (.46,.066,.059,.127,.033),(.64,.073,.098,.103,.025),(.80,.10,.045,.068,.014),(.92,.139,-.04,.008,.004)]],
             lambda j,k:tip if j>=4 and gull else back if k<6 else breast,12)
        for k in range(17):
            t=k/16
            x=.09+.57*t
            end=x+.065+t**4*(.36 if gull else .44)
            z=-.265+.20*t
            tube([(s*x,.026+.056*t,.087,.028,.012),
                  (s*(x+.04),.024+.067*t,-.04,.048,.014),
                  (s*(end-.015),.013+.091*t+.042*t**5,z,.035,.007),
                  (s*end,.008+.1*t+.05*t**5,z-.037,.005,.002)],
                 lambda j,m:tip if j>=2 and (not gull or k>11) else (back if k%2 else breast),8)
        finish()
    export('gull' if gull else 'eagle')
