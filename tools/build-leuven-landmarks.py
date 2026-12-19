import bpy, math, random, pathlib, sys
from mathutils import Vector
from math import sin,cos,pi
if '--' not in sys.argv or not sys.argv[sys.argv.index('--')+1:]: raise SystemExit('Usage: blender -b --python tools/build-leuven-landmarks.py -- ABSOLUTE_OUTPUT_DIRECTORY')
out=pathlib.Path(sys.argv[sys.argv.index('--')+1]).resolve();out.mkdir(parents=True,exist_ok=True)
rng=random.Random(44)
def mat(n,c,rough=.85):
 m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;return m
stones=[mat('Sandstone '+str(i),c) for i,c in enumerate([(.53,.43,.305),(.46,.365,.255),(.56,.48,.355),(.43,.384,.32),(.50,.42,.338),(.6,.509,.39)])]
mortar=mat('Weathered recessed mortar',(.32,.273,.214))
slates=[mat('Slate '+str(i),c) for i,c in enumerate([(.08,.106,.12),(.111,.139,.158),(.102,.121,.137),(.133,.151,.158)])]
glass=mat('Smoky blue glazing',(.044,.075,.088),.31)
oak=mat('Aged oak',(.112,.059,.034))
def mesh(n,v,f,m):
 d=bpy.data.meshes.new(n);d.from_pydata(v,[],f);d.update();o=bpy.data.objects.new(n,d);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
F=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def cube(n,x,y,z,w,d,h,m):
 return mesh(n,[(x+dx*w/2,y+dy*d/2,z+dz*h/2) for dx,dy,dz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]],F,m)
def skin(n,pts,y1,y2,m):
 L=len(pts);return mesh(n,[(x,y,z) for y in (y1,y2) for x,z in pts],[tuple(range(L)),tuple(range(2*L-1,L-1,-1))]+[(i,i+L,(i+1)%L+L,(i+1)%L) for i in range(L)],m)
def flip(ob):
 for v in ob.data.vertices:v.co.x,v.co.y=v.co.y,v.co.x
 return ob
def rod(n,a,b,ra,rb,m,s=8):
 a,b=Vector(a),Vector(b); t=(b-a).normalized();u=t.cross(Vector((0,1,.003))).normalized();v=t.cross(u)
 verts=[tuple(p+q*(u*cos(i*2*pi/s)+v*sin(i*2*pi/s))) for p,q in ((a,ra),(b,rb)) for i in range(s)]
 return mesh(n,verts,[tuple(range(s-1,-1,-1)),tuple(range(s,2*s))]+[(i,(i+1)%s,(i+1)%s+s,i+s) for i in range(s)],m)
def clear():
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def batch():
 obs=[o for o in bpy.context.scene.objects if o.type=='MESH']
 buckets={}
 for o in obs:buckets.setdefault(o.data.materials[0].name,[]).append(o)
 for n,g in buckets.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in g:o.select_set(True)
  bpy.context.view_layer.objects.active=g[0]
  if len(g)>1:bpy.ops.object.join()
  bpy.context.object.name=n
def tris():
 return sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')
def save(n):
 batch()
 bpy.ops.wm.save_as_mainfile(filepath=str(out/(n+'.blend')))
 bpy.ops.export_scene.gltf(filepath=str(out/(n+'.glb')),export_format='GLB',export_yup=True)
 print(n,tris(),flush=True)
def bridge():
 # X follows the span, Y its width; z=0 is the bank datum and z=2.24 the deck.
 for side in (-1,1):
  y=side*1.69
  for i in range(23):
   a=pi*i/23+.014;b=pi*(i+1)/23-.014
   skin('Voussoir',[(r*cos(t),.67+r*.66*sin(t)) for r,t in ((2.34,a),(2.34,b),(2.78,b),(2.78,a))],y-.15,y+.15,rng.choice(stones))
  for j in range(7):
   z=.16+j*.303
   for i in range(15):
    x=-4.85+i*.68+(j%2)*.24
    if abs(x)>4.95 or (x/2.95)**2+((z-.64)/1.93)**2<1 and (z>.64 or abs(x)<2.78):continue
    cube('Masonry',x,y,z,.651,.30,.275,rng.choice(stones))
  for i in range(19):
   x=(i-9)*.54; bump=.14*(1-(x/5.15)**2)
   for j in range(3):cube('Parapet ashlar',x,y,2.38+j*.198+bump,.51,.28,.181,rng.choice(stones))
   cube('Rounded coping',x,y,3.012+bump,.534,.40,.122,stones[(i*3)%len(stones)])
  for a in (-1,1):
   cube('End pier',a*5.09,y,1.58,.44,.55,2.92,stones[2]);cube('Pier cap',a*5.09,y,3.08,.56,.63,.14,stones[5])
 pts=[(-5.3,1.91),(-3.6,2.045),(0,2.17),(3.6,2.045),(5.3,1.91),(5.3,2.24),(3.6,2.31),(0,2.41),(-3.6,2.31),(-5.3,2.24)]
 skin('Deck',pts,-1.69,1.69,mortar)
 for j in range(11):
  y=(j-5)*.274
  for i in range(40):
   x=(i-19.5)*.254+(j%2)*.09
   cube('Setts',x,y,2.4-abs(x)*.034,.23,.248,.085,rng.choice(stones))
 # Inner vault extends between portals.
 for i in range(25):
  a=pi*i/25;b=pi*(i+1)/25
  skin('Arch barrel',[(r*cos(t),.67+r*.66*sin(t)) for r,t in ((2.34,a),(2.34,b),(2.52,b),(2.52,a))],-1.55,1.55,stones[i%6])
def window(x,y,z,w,h,side=False):
 # Model arch openings dark and visibly recessed within their stone hood.
 q=w/2;spring=z+h*.68
 tips=[(-q,z),(q,z),(q,spring),(.86*q,spring+h*.12),(.54*q,spring+h*.23),(0,z+h),(-.54*q,spring+h*.23),(-.86*q,spring+h*.12),(-q,spring)]
 def shape(pts,thick,mt,label):
  if side:return flip(skin(label,[(y+a,b) for a,b in pts],x-thick,x+thick,mt))
  return skin(label,[(x+a,b) for a,b in pts],y-thick,y+thick,mt)
 shape([(a*1.16,z+(b-z)*1.065-.08) for a,b in tips],.18,stones[5],'Carved portal hood')
 if side:x+=.186*(1 if x>0 else -1)
 else:y+=.186*(1 if y>0 else -1)
 shape(tips,.025,glass,'Pointed recessed window')
 for i in (-1,0,1):
  if side: cube('Mullion',x,y+i*w*.245,z+h*.38,.10,.079,h*.78,stones[3])
  else: cube('Mullion',x+i*w*.245,y,z+h*.38,.079,.10,h*.78,stones[3])
def church():
 def gable(y1,y2,w,wall,peak):
  skin('Slate ridge',[(-w/2,wall),(w/2,wall),(0,peak)],y1,y2,slates[0])
  for s in (-1,1):
   for j in range(1,17):
    q=j/18; x=s*q*w/2;z=peak-q*(peak-wall)+.025
    rod('Slate course',(x,y1-.025,z),(x,y2+.025,z),.045,.045,slates[(j+s)%4],4)
   rod('Roof gutter',(s*w/2,y1,wall),(s*w/2,y2,wall),.14,.14,slates[2],6)
 cube('Central nave',0,1.4,6.65,10.8,29,13.3,stones[2]);gable(-13.6,16.3,11.4,13.3,19.65)
 for x in (-7.16,7.16):
  cube('Lower side aisle',x,.8,4.52,4.45,25.9,9.04,stones[1])
  for j in range(7):
   y=-10.3+j*3.48
   window(x*1.30,y,2.45,1.75,4.95,True)
   rx=x*1.35
   for i in range(5):cube('Stepped buttress',rx,y-1.64,.77+i*1.57,1.38-i*.17,.78,1.57,stones[(j+i)%6])
   rod('Flying buttress',(x*1.34,y-1.64,7.52),(x*.74,y-1.64,11.3),.35,.31,stones[4],5)
  for j in range(6):
   y=-8.54+j*3.55
   window(x*.755,y,9.66,1.68,2.69,True)
  cube('Ashlar plinth',x,.8,.39,4.73,26,.76,stones[3])
 for x in (-4.65,4.65):
  cube('Unfinished west tower',x,-14.5,8,4.12,5.6,16,stones[3])
  window(x,-17.33,9.65,2.14,4.29)
  for i in range(4):cube('Tower crown course',x,-14.5,15.46+i*.37,4.27+(i%2)*.15,5.72+(i%2)*.15,.22,stones[(i+2)%6])
  for sx in (-1,1):
   cube('Tower buttress',x+sx*1.99,-17.23,6.9,.53,.74,13.8,stones[4])
 cube('Central westwork',0,-14.57,7.6,5.6,5.5,15.2,stones[2]);window(0,-17.345,6.12,3.15,6.73)
 skin('Central entry',[(-1.22,0),(1.22,0),(1.22,2.83),(0,4.26),(-1.22,2.83)],-17.50,-17.30,oak)
 for y in (-10.9,-6,-2,2,6,10,14):
  for s in (-1,1):
   cube('Side-aisle cap',s*7.16,y,8.98,4.62,3.9,.29,stones[3])
 for s in (-1,1):
  for j in range(38):
   z=.45+j*.39
   cube('Westwork limestone beds',s*4.65,-17.315,z,4.10,.052,.025,stones[(j+s)%6])
 cube('Front steps',0,-17.80,.135,6.34,1.51,.27,stones[3])
 cube('Front steps',0,-17.53,.27,5.42,1.14,.25,stones[4])
def tree():
 barks=[mat('Linden bark '+str(i),c) for i,c in enumerate([(.19,.132,.093),(.247,.185,.126),(.135,.095,.073),(.258,.213,.162)])]
 leaves=[mat('Linden foliage '+str(i),c) for i,c in enumerate([(.12,.22,.031),(.214,.329,.065),(.285,.39,.085),(.153,.281,.038),(.315,.41,.109),(.18,.323,.078)])]
 trunk=[(0,0,-.17),(.03,.07,1.67),(-.25,.04,3.27),(-.06,.31,5.03),(.22,.38,6.25),(.40,.74,7.16)]
 for a,b,r,s in zip(trunk,trunk[1:],[.61,.50,.40,.27,.15],[.50,.40,.27,.15,.035]):rod('Curved trunk',a,b,r,s,barks[0],14)
 for i in range(9):
  a=2*pi*i/9;rod('Flared root',(0,0,.26),(cos(a)*rng.uniform(.76,1.43),sin(a)*rng.uniform(.76,1.43),-.04),rng.uniform(.18,.32),.036,barks[i%4],7)
 for i in range(14):
  ang=i*2.399963;z=rng.uniform(2.85,5.9);reach=rng.uniform(1.7,4.2); top=z+rng.uniform(1.5,3.65)
  mid=(.51*reach*cos(ang),.50*reach*sin(ang),z+.53*(top-z));end=(reach*cos(ang),reach*sin(ang),top)
  rod('Primary fork',(0,.17,z),mid,.21,.115,barks[i%4]);rod('Upper fork',mid,end,.115,.039,barks[(i+1)%4])
  for j in range(12):
   t=rng.uniform(.28,1.05);s=ang+rng.uniform(-.63,.65);rad=reach*t
   X=cos(s)*rad;Y=sin(s)*rad;Z=z+(top-z)*t+rng.uniform(-.23,.84)
   if j%3==0:rod('Secondary twig',mid,(X,Y,Z),.048,.013,barks[i%4],6)
   # Irregular open foliage clusters with individually angled heart-shaped leaflets.
   for k in range(19):
    rr=rng.random()**.5*rng.uniform(.30,.75);aa=rng.uniform(0,2*pi);x=X+cos(aa)*rr;y=Y+sin(aa)*rr;zz=Z+rng.uniform(-.54,.56)
    s=rng.uniform(.13,.33);theta=rng.uniform(0,2*pi);cs=cos(theta);sn=sin(theta);tilt=rng.uniform(-.7,.7)
    v=[(x+s*(u*cs-vv*sn),y+s*(u*sn+vv*cs),zz+s*(h+u*tilt)) for u,vv,h in [(0,0,.15),(-.40,-.36,0),(-.51,.08,.05),(-.34,.4,.13),(0,.81,.04),(.35,.38,.04),(.51,.08,-.06),(.40,-.35,0),(0,-.2,.04)]]
    mesh('Linden leaf',v,[(8,n,(n+1)%8) for n in range(8)],leaves[rng.randrange(6)])
for name,fn in [('leuven-brug',bridge),('leuven-kerk',church),('leuven-linde',tree)]:
 clear();fn();save(name)
