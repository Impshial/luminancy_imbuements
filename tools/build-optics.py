from pathlib import Path
import argparse, json, math
from PIL import Image,ImageStat
parser=argparse.ArgumentParser(description='Bake the simulator mesh from the Luminancy reference directory.')
parser.add_argument('reference',type=Path)
ref=parser.parse_args().reference
assets=ref/'assets/luminancy'
models=assets/'models/block/optics'
out=Path(__file__).resolve().parents[1]/'public'
meshes={}
def mesh(name):
    return meshes.setdefault(name,{'v':[],'f':[]})
def read(name,key):
    m=mesh(key); offset=len(m['v'])
    for line in (models/(name+'.obj')).read_text().splitlines():
        a=line.split()
        if not a: continue
        if a[0]=='v':
            x,y,z=map(float,a[1:4])
            m['v'].append([round(x-.5,5),round(y,5),round(z-.5,5)])
        if a[0]=='usemtl':material=a[1]
        if a[0]=='f':m['f'].append([material,*[offset+int(i.split('/')[0])-1 for i in a[1:]]])
for key,parts in {'R':['resonator_housing','resonator_glass'],'M':['mirror'],'S':['splitter_housing','splitter_glass','splitter_lens'],'C':['spectra_collector']}.items():
    for part in parts:read(part,key)
profile=json.loads((ref/'platform-profile.json').read_text())
m=mesh('P')
def ring(y,r):
    k=math.sqrt(2)-1
    return [[round(x*r/16,5),y/16-1,round(z*r/16,5)] for x,z in [(k,-1),(1,-k),(1,k),(k,1),(-k,1),(-1,k),(-1,-k),(-k,-1)]]
rings=profile['rings_y_halfWidth']+[[16,r] for r in profile['topGoldInlayHalfWidths']]
for i,(y,r) in enumerate(rings):
    m['v'].extend(ring(y,r))
    if i:
        for j in range(8):
            a=(i-1)*8+j;b=(i-1)*8+(j+1)%8
            mat='gold' if i in [5,11,len(rings)-1] else 'iron' if i in [2,14] else 'black'
            m['f'].append([mat,a,a+8,b+8,b])
top=(len(rings)-1)*8
m['f'].append(['black',*[top+i for i in reversed(range(8))]])
# Socket and violet insets sit flush with the top and side panels.
def face(mat,verts):
    at=len(m['v']);m['v'].extend(verts);m['f'].append([mat,*range(at,at+len(verts))])
face('socket',[[-.0625,.001,-.0625],[-.0625,.001,.0625],[.0625,.001,.0625],[.0625,.001,-.0625]])
for j in [0,1,2,3]:
    def panel(x,y,z):
        for n in range(j):x,z=-z,x
        return [x,y,z]
    face('purple',[panel(x,y,-.3135) for x,y in [(-.083,-.39),(.083,-.39),(.083,-.62),(-.083,-.62)]])
colors={}
for p in (assets/'textures/block/optics').glob('*.png'):
    im=Image.open(p).convert('RGB')
    colors[p.stem]=[round(v) for v in ImageStat.Stat(im).mean]
colors.update(socket=[14,13,24],indicator=[235,224,255])
(out/'geometry.js').write_text('// Indexed faces adapted from the Luminancy 0.3.33 OBJ fittings and Platform profile.\nconst GEOMETRY='+json.dumps({'mesh':meshes,'colors':colors},separators=(',',':'))+'\n')
