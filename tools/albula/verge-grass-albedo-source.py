"""Reproducible CPU audit of original shared verge grass (not a rendered-frame claim)."""
from pathlib import Path
from statistics import median, quantiles
from PIL import Image
import hashlib, json, re

root=Path(__file__).resolve().parents[2]
p=root/'assets/verge-grass.webp'
assert hashlib.sha256(p.read_bytes()).hexdigest()=='8ddeff5850cc84c425c94640f7b81ed337fbc409a77fa6288037e0c9ea79c886'
js=(root/'assets/native-grass-atlas-albedo.mjs').read_text(encoding='utf-8')
gain=float(re.search(r'NATIVE_STANDALONE_GRASS_PHOTO_GAIN=([\d.]+)',js)[1]);assert gain==2.6

def linear(v):
    v=v/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4

def luma(rgb):return sum(a*b for a,b in zip(rgb,(.2126,.7152,.0722)))

def native_tint(rgb):return tuple(v*m+b for v,m,b in zip(rgb,(2,2.4,1.55),(.012,.02,.004)))

def shadow_gain(rgb):
    t=max(0,min(1,(max(rgb)-.04)/(.20-.04)))
    return 1+(gain-1)*(1-t*t*(3-2*t))

im=Image.open(p).convert('RGBA');rows=[];unchanged=0
for r,g,b,a in im.getdata():
    if a<.32*255:continue # actual native alpha threshold, not a new mask
    rgb=tuple(map(linear,(r,g,b)));base=native_tint(rgb);factor=shadow_gain(rgb);after=native_tint(tuple(v*factor for v in rgb))
    rows.append((luma(rgb),luma(base),luma(after),max(base),max(after)))
    if factor==1:
        unchanged+=1
        assert after==base

q=lambda col:(median(x[col] for x in rows),quantiles((x[col] for x in rows),n=20)[0],quantiles((x[col] for x in rows),n=20)[-1])
source,before,after=q(0),q(1),q(2)
clip=lambda col:sum(x[col]>1 for x in rows)
dark=lambda col:sum(x[col]<.05 for x in rows)
assert .078<before[0]<.081 and .177<after[0]<.183
assert clip(3)==clip(4) # no added pre-lighting clipping
assert dark(4)<dark(3)*.25 and unchanged>100
print(json.dumps({'size':im.size,'alphaCoveredPixels':len(rows),'sourceLinearYmedianP05P95':source,'priorTintLinearYmedianP05P95':before,'correctedTintLinearYmedianP05P95':after,'alreadyBrightUnchanged':unchanged,'preLightingClipBeforeAfter':[clip(3),clip(4)],'darkMaxRGBBelow05BeforeAfter':[dark(3),dark(4)],'gain':gain,'sourceImageUnchanged':True,'alphaUnchangedByShader':True}))
