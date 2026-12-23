#!/usr/bin/env python3
"""Makes what the helicopter page needs: ground height along every route (map/lib/ground.json) and the
train models (static/helicopter/*.glb). usage: heli.py <empty work folder>; needs numpy and pillow."""
import sys,json,math,struct,pathlib,urllib.request,io
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
root=pathlib.Path(__file__).resolve().parents[2];Z=11;STEP=400
rail=json.loads((root/"map/lib/rail.json").read_text());KX=111320*math.cos(math.radians(40.78));KY=111132
def tile(la,lo):return (lo+180)/360*2**Z,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**Z
pts=[]
for s in rail["shapes"]:
    p=np.array(s["p"],float);x,y=(p[:,0]+73)*KX,(p[:,1]-40.7)*KY;c=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))];c*=s["len"]/c[-1]
    d=np.arange(0,s["len"]+STEP,STEP).clip(max=s["len"]);pts.append(np.c_[np.interp(d,c,p[:,0]),np.interp(d,c,p[:,1])])
need={tuple(int(v) for v in tile(la,lo)) for q in pts for lo,la in q}
def fetch(t):
    b=urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png",timeout=30).read()
    a=np.asarray(Image.open(io.BytesIO(b)).convert("RGB")).astype(float);return t,a[...,0]*256+a[...,1]+a[...,2]/256-32768
with ThreadPoolExecutor(12) as ex:T=dict(ex.map(fetch,need))
def h(lo,la):
    x,y=tile(la,lo);return max(0,T[int(x),int(y)][min(255,int(y%1*256)),min(255,int(x%1*256))])
g=[[int(round(h(lo,la))) for lo,la in q] for q in pts]
(root/"map/lib/ground.json").write_text(json.dumps({"step":STEP,"z":g},separators=(",",":")))
print(len(need),"tiles, highest ground",max(map(max,g)),"m")
# ---------- models: x across, y along the train, z up, which is the frame Google's 3D map uses
class M:
    def __init__(s):s.m={}
    def quad(s,c,q):
        n=np.cross(np.subtract(q[1],q[0]),np.subtract(q[3],q[0]));n=n/(np.linalg.norm(n) or 1);v=s.m.setdefault(c,[])
        for i in(0,1,2,0,2,3):v.append((*q[i],*n))
    def box(s,c,x0,x1,y0,y1,z0,z1):
        P=lambda x,y,z:(x,y,z)
        for q in([P(x1,y0,z0),P(x1,y1,z0),P(x1,y1,z1),P(x1,y0,z1)],[P(x0,y1,z0),P(x0,y0,z0),P(x0,y0,z1),P(x0,y1,z1)],[P(x0,y0,z0),P(x1,y0,z0),P(x1,y0,z1),P(x0,y0,z1)],
                 [P(x1,y1,z0),P(x0,y1,z0),P(x0,y1,z1),P(x1,y1,z1)],[P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1)]):s.quad(c,q)
    def save(s,f):
        b=b"";views=[];acc=[];pr=[];mats=[]
        for i,(c,v) in enumerate(s.m.items()):
            a=np.array(v,"<f4");rgb=[int(c[k:k+2],16)/255 for k in(1,3,5)];mats.append({"pbrMetallicRoughness":{"baseColorFactor":[q**2.2 for q in rgb]+[1],"metallicFactor":0.1,"roughnessFactor":.55},"doubleSided":True})
            for k in(0,3):
                d=a[:,k:k+3];views.append({"buffer":0,"byteOffset":len(b),"byteLength":d.nbytes,"target":34962});e={"bufferView":len(views)-1,"componentType":5126,"count":len(d),"type":"VEC3"}
                if k==0:e["min"]=[float(x) for x in d.min(0)];e["max"]=[float(x) for x in d.max(0)]
                acc.append(e);b+=d.tobytes()
            pr.append({"attributes":{"POSITION":len(acc)-2,"NORMAL":len(acc)-1},"material":i})
        j=json.dumps({"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":pr}],"materials":mats,"accessors":acc,"bufferViews":views,"buffers":[{"byteLength":len(b)}]},separators=(",",":")).encode()
        j+=b" "*(-len(j)%4);f.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(j)+len(b))+struct.pack("<I4s",len(j),b"JSON")+j+struct.pack("<I4s",len(b),b"BIN\0")+b);print(f.name,f.stat().st_size)
def car(kind):
    m=M();L=12.7;X=1.52;H=4.4 if kind=="double" else 3.85
    m.box("#2b2e30",-1.2,1.2,-L+1,L-1,.3,1);body="#e9ecec" if kind=="engine" else "#cfd4d6"
    m.box(body,-X,X,-L,L,1,H-.35);m.box("#8d9599",-X+.3,X-.3,-L,L,H-.35,H)
    e=.03
    def strip(c,y0,y1,z0,z1,k=e):m.box(c,-X-k,X+k,y0,y1,z0,z1)
    if kind=="engine":strip("#1f4f9e",-L,L,1,1.6);strip("#f2c51d",-L,L,1.6,1.8);strip("#15181b",L-2.6,L-1.2,2.4,3.1);strip("#15181b",-L+1.2,-L+2.6,2.4,3.1)
    else:
        strip("#1f4f9e",-L,L,1.05,1.3)
        for z0,z1 in([(1.45,2.1),(2.9,3.6)] if kind=="double" else [(2.05,2.95)]):strip("#1b2226",-L+1,L-1,z0,z1)
        if kind!="double":
            for y in(-6.4,6.4):strip("#aab1b4",y-.75,y+.75,1.1,3.2,.05)
    for s in(-1,1):
        y=sorted((s*L,s*(L+.04)));m.box("#f2c51d" if kind=="engine" else "#23292d",-X+.05,X-.05,*y,1.05,H-.4);y=sorted((s*(L+.04),s*(L+.07)));m.box("#f2c51d",-1.4,1.4,*y,1.3,1.55)
    m.save(root/"static/helicopter"/f"{kind}.glb")
(root/"static/helicopter").mkdir(parents=True,exist_ok=True)
for k in("single","double","engine"):car(k)
