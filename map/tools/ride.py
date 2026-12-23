#!/usr/bin/env python3
"""Builds the 3D ride data for one stretch from Overture parquet extracts and terrain tiles.
usage: ride.py <folder with bld/seg/inf/land/use/water.pq and tiles/> <out.json>
Lengths in the output are decimetres from ORIGIN. Trees marked in the source are used where they exist;
the rest are placed along streets and in yards, because no free source maps every tree."""
import sys,os,json,math,glob,random,collections
import numpy as np,shapely,pyarrow.parquet as pq
from shapely import STRtree
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import unary_union
from multiprocessing import Pool
from PIL import Image
SRC,OUT=sys.argv[1],sys.argv[2];os.chdir(SRC)
KX=111320*math.cos(math.radians(40.78));KY=111132;OX,OY=-54500,-4700
XW,XE=-60300,-48350;REACH=620;TILE=400;Z=15
rnd=random.Random(7)
# ---------- terrain
T={}
for f in glob.glob('tiles/*.png'):
    z,x,y=map(int,os.path.basename(f)[:-4].split('_'));a=np.asarray(Image.open(f).convert('RGB')).astype(float);T[x,y]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
def H(x,y):
    lo=x/KX-73;la=y/KY+40.7;px=(lo+180)/360*2**Z*256-.5;py=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**Z*256-.5
    i,j=math.floor(px),math.floor(py);u,v=px-i,py-j
    g=lambda i,j:T[i//256,j//256][j%256,i%256]
    return (g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v
def xf(g):return shapely.transform(shapely.force_2d(g),lambda c:np.c_[(c[:,0]+73)*KX,(c[:,1]-40.7)*KY])
def load(n):
    r=pq.read_table(n+'.pq').to_pylist()
    for x in r:x['g']=xf(shapely.from_wkb(x['geometry']))
    return r
seg=load('seg');rail=[s for s in seg if s['subtype']=='rail' and s['class']=='standard_gauge']
# ---------- the two main tracks, joined from their mapped pieces and smoothed
def chain(name,west):
    ls=[s for s in rail if (s['names']or{}).get('primary')=='Montauk Branch']
    ls=[s for s in ls if (s['g'].coords[0][0]>s['g'].coords[-1][0])==west and (s['g'].length>5000 or s['g'].length<40)]
    ls=[s['g'] for s in ls if s['g'].bounds[0]<-58500];ls.sort(key=lambda g:g.coords[0][0]*(-1 if west else 1))
    p=[]
    for g in ls:
        c=list(g.coords)
        if p and math.dist(p[-1],c[0])>1:raise SystemExit(f'gap {name} {p[-1]} {c[0]}')
        p+=c[1:] if p else c
    return LineString(p)
def smooth(l,step=5,sig=50):
    n=max(2,int(l.length/step));s=np.linspace(0,l.length,n+1);p=shapely.get_coordinates(shapely.line_interpolate_point(l,s))
    k=int(3*sig/step);w=np.exp(-.5*(np.arange(-k,k+1)*step/sig)**2);w/=w.sum()
    if n<=k:return p
    def g(p):
        e=np.r_[2*p[0]-p[k:0:-1],p,2*p[-1]-p[-2:-k-2:-1]];return np.c_[np.convolve(e[:,0],w,'valid'),np.convolve(e[:,1],w,'valid')]
    a=g(p);return a+g(p-a) # the second pass keeps real curves from being pulled inward
def clip(p):return p[(p[:,0]>XW)&(p[:,0]<XE)]
EB=clip(smooth(chain('eb',False)));WB=clip(smooth(chain('wb',True)))
eb,wb=LineString(EB),LineString(WB)
# ---------- height of the line: the embankment where the terrain has it, bridged across gaps
step=20;S=np.arange(0,eb.length,step);C=shapely.get_coordinates(shapely.line_interpolate_point(eb,S));D=np.gradient(C,axis=0);D/=np.hypot(*D.T)[:,None];N=np.c_[-D[:,1],D[:,0]]
mid=np.array([[H(*(c+n*o)) for o in(0,3,-3,5)] for c,n in zip(C,N)]).max(1)
side=np.array([np.median([H(*(c+n*o)) for o in(-90,-60,-40,40,60,90)]) for c,n in zip(C,N)])
up=mid-side>3.2;K=np.where(up)[0]
top=np.maximum(np.interp(S,S[K],mid[K]),side+5.2)
k=np.exp(-.5*(np.arange(-20,21)*step/140)**2);k/=k.sum();top=np.convolve(np.pad(top,20,mode='edge'),k,'valid')
print('rail above ground min/median/max',np.round(np.percentile(top-side,[0,50,100]),1),'share on mapped embankment',round(up.mean(),2))
def zat(x,y):return float(np.interp(eb.project(Point(x,y)),S,top))
# ---------- bridges: short ones cross roads, long ones are viaducts
br=[]
for s in rail:
    if (s['names']or{}).get('primary')!='Montauk Branch' or s['g'].length<5000 or s['g'].coords[0][0]>s['g'].coords[-1][0] and False:continue
    for r in s['level_rules'] or []:
        if r['value']==1 and r['between']:
            a,b=(s['g'].interpolate(t,normalized=True) for t in r['between'])
            if all(XW<p.x<XE for p in(a,b)):br.append(sorted((eb.project(a),eb.project(b))))
br.sort();m=[]
for a,b in br:
    if m and a<m[-1][1]+6:m[-1][1]=max(m[-1][1],b)
    else:m.append([a,b])
print('bridges',[(round(a),round(b-a)) for a,b in m])
# ---------- tracks and the bed they lie on
near=eb.buffer(32);tracks=[]
for l in(EB,WB):tracks.append(l)
for s in rail:
    g=s['g']
    if g.length>5000 and (s['names']or{}).get('primary')=='Montauk Branch':continue
    for part in shapely.get_parts(g.intersection(near)):
        if part.geom_type!='LineString' or part.length<25:continue
        p=smooth(part) if part.length>170 else np.array(part.coords);p=clip(p)
        if len(p)>1 and max(min(eb.distance(Point(q)),wb.distance(Point(q))) for q in p)>1.4:tracks.append(p)
print('tracks',len(tracks))
allt=unary_union([LineString(t) for t in tracks])
bed=[]
for i,(c,n) in enumerate(zip(C,N)):
    x=LineString([c-n*30,c+n*30]).intersection(allt);o=[float(np.dot(q-c,n)) for q in shapely.get_coordinates(x)] or [0]
    bed.append((min(o)-3.1,max(o)+3.1))
bed=np.array(bed)
for j in(0,1):bed[:,j]=np.convolve(np.pad(bed[:,j],2,mode='edge'),np.ones(5)/5,'valid')
bed[:,0]=np.minimum(bed[:,0],np.minimum(np.roll(bed[:,0],1),np.roll(bed[:,0],-1)));bed[:,1]=np.maximum(bed[:,1],np.maximum(np.roll(bed[:,1],1),np.roll(bed[:,1],-1)))
# ---------- platforms, kept clear of the trains
clear=unary_union([LineString(t).buffer(1.72) for t in tracks]);plats=[]
stops=[(v[0],(v[1]+73)*KX,(v[2]-40.7)*KY) for v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../lib/rail.json')))['stops'].values()]
for x in load('inf'):
    if x['class']=='platform' and 'rail' in str(x['source_tags']):
        g=x['g'] if x['g'].geom_type=='Polygon' else x['g'].buffer(3.6,cap_style='flat')
        if g.distance(eb)>25 or not XW<g.centroid.x<XE:continue
        g=max(shapely.get_parts(g.difference(clear).buffer(-.4).buffer(.4)),key=lambda q:q.area).simplify(.15)
        nm=min(stops,key=lambda s:g.distance(Point(s[1],s[2])))[0];plats.append((nm,g));print('platform',nm,round(g.length/2),'m long, gap to track',round(g.distance(eb),2),round(g.distance(wb),2))
platarea=unary_union([p for _,p in plats])
# ---------- everything around it
zone=eb.buffer(REACH);keep=eb.buffer(9).union(wb.buffer(9)).union(platarea.buffer(2))
def rects(g):
    """a footprint as up to three rectangles that share one angle, so each can carry its own roof"""
    m=g.minimum_rotated_rectangle
    if m.geom_type!='Polygon':return None
    c=np.array(m.exterior.coords);e=c[1]-c[0];f=c[2]-c[1];a=math.atan2(*(e if np.hypot(*e)>=np.hypot(*f) else f)[::-1])
    r=shapely.affinity.rotate(g,-a,origin=(0,0),use_radians=True).simplify(.7);out=[];first=r.area
    for _ in range(3):
        q=shapely.get_coordinates(r);xs=np.unique(np.round(q[:,0]*2)/2);ys=np.unique(np.round(q[:,1]*2)/2)
        pick=lambda v:v if len(v)<=9 else v[np.linspace(0,len(v)-1,9).round().astype(int)]
        xs,ys=pick(xs),pick(ys);i,j=np.triu_indices(len(xs),1);u,v=np.triu_indices(len(ys),1)
        X0,Y0=np.repeat(xs[i],len(u)),np.tile(ys[u],len(i));X1,Y1=np.repeat(xs[j],len(u)),np.tile(ys[v],len(i))
        A=(X1-X0)*(Y1-Y0);o=(A>7)&(X1-X0>2.2)&(Y1-Y0>2.2)
        if not o.any():break
        B=shapely.box(X0[o],Y0[o],X1[o],Y1[o]);I=shapely.area(shapely.intersection(B,r));s=np.where(I>A[o]*.93,I,0);b=int(s.argmax())
        if s[b]<max(7,first*.08):break
        x0,y0,x1,y1=B[b].bounds;out.append(((x0+x1)/2,(y0+y1)/2,x1-x0,y1-y0))
        r=r.difference(B[b].buffer(.3));r=max(shapely.get_parts(r),key=lambda p:p.area) if not r.is_empty else r
        if r.is_empty or r.area<7 or r.geom_type!='Polygon':break
    if sum(w*d for _,_,w,d in out)<first*.72:return None
    return a,[(x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a),w,d) for x,y,w,d in out]
def one(t):
    g,h,home=t;h=h or (6.4 if g.area>60 else 3.2);return (g,h,home,rects(g) if h<13 and g.area<420 else None)
if __name__=='__main__':
    B=[]
    for b in load('bld'):
        g=b['g']
        if b['is_underground'] or not zone.intersects(g.centroid):continue
        g=max(shapely.get_parts(g),key=lambda p:p.area)
        if g.area<9:continue
        if g.intersection(keep).area>.25*g.area:continue
        g=Polygon(g.exterior).buffer(0)
        if g.geom_type!='Polygon':continue
        h=b['height'] or ((b['num_floors'] or 0)*3.2 or None);B.append((g,h,b['subtype'] in(None,'residential','outbuilding')))
    with Pool(4) as p:B=p.map(one,B,200)
    print('buildings',len(B),'with roofs',sum(b[3] is not None for b in B))
    W={'motorway':22,'trunk':16,'primary':14,'secondary':11.5,'tertiary':9.5,'residential':8,'unclassified':8,'living_street':6,'service':4.5,'unknown':4.5}
    R=[(s['class'],s['g'],s['subclass']) for s in seg if s['subtype']=='road' and s['g'].intersects(zone)]
    roads=[(c,g,W[c]) for c,g,sc in R if c in W and sc not in('parking_aisle','driveway')]
    drives=[(c,g,3.2) for c,g,sc in R if c in W and sc in('parking_aisle','driveway')]
    walks=[g for c,g,sc in R if c in('footway','path','pedestrian') and sc!='crosswalk']
    G=[]
    KIND={'pitch':1,'park':0,'grass':0,'playground':2,'cemetery':0,'school':3,'retail':4,'golf_course':0,'garden':0,'recreation_ground':0,'commercial':4,'industrial':4,'track':2,'religious':3}
    for u in load('use'):
        if u['class'] in KIND and u['g'].geom_type in('Polygon','MultiPolygon') and u['g'].intersects(zone):G.append((KIND[u['class']],u['g']))
    inf=load('inf')
    for u in inf:
        if u['class']=='parking' and u['g'].geom_type=='Polygon' and u['g'].intersects(zone):G.append((7,u['g']))
    G+=[(6,u['g']) for u in load('land') if u['class'] in('wood','forest') and u['g'].geom_type in('Polygon','MultiPolygon') and u['g'].intersects(zone)]
    G+=[(5,u['g']) for u in load('water') if u['g'].geom_type in('Polygon','MultiPolygon') and u['class']!='swimming_pool' and u['g'].intersects(zone)]
    pools=[u['g'] for u in load('water') if u['class']=='swimming_pool' and u['g'].intersects(zone)]
    G.sort(key=lambda x:{3:0,4:1,0:2,6:3,7:4,2:5,1:6,5:7}[x[0]])
    # trees
    solid=[b[0].buffer(1.6) for b in B]+[g.buffer(w/2+.8) for _,g,w in roads+drives]+[g for k,g in G if k in(1,2,4,5,7)]+[eb.buffer(17),wb.buffer(17),platarea.buffer(8)]
    tree=STRtree(solid);trees=[]
    def tryat(x,y,s):
        p=Point(x,y)
        if XW<x<XE and zone.contains(p) and not len(tree.query(p,'intersects')):trees.append((x,y,s))
    real=0
    for u in load('land'):
        if u['class']=='tree':
            q=u['g'];n=len(trees);
            if XW<q.x<XE and zone.contains(q) and eb.distance(q)>12:trees.append((q.x,q.y,rnd.uniform(.8,1.2)));real+=1
    for c,g,w in roads:
        if c in('residential','tertiary','unclassified'):
            for l in shapely.get_parts(g):
                d=rnd.uniform(0,12)
                while d<l.length-2:
                    a=l.interpolate(d);b=l.interpolate(d+1);nx,ny=-(b.y-a.y),b.x-a.x
                    for sg in(1,-1):
                        if rnd.random()<.5:tryat(a.x+nx*sg*(w/2+1.9),a.y+ny*sg*(w/2+1.9),rnd.uniform(.75,1.25))
                    d+=rnd.uniform(11,18)
    for b in B:
        if b[2] and b[0].area>50 and rnd.random()<.75:
            c=b[0].centroid;t=rnd.uniform(0,6.283);r=rnd.uniform(9,17);tryat(c.x+math.cos(t)*r,c.y+math.sin(t)*r,rnd.uniform(.5,1.15))
    for k,g in G:
        if k in(0,6):
            a=min(g.area,60000);x0,y0,x1,y1=g.bounds
            for _ in range(int(a/(90 if k==6 else 420)*((x1-x0)*(y1-y0)/max(1,g.area)))):
                x,y=rnd.uniform(x0,x1),rnd.uniform(y0,y1)
                if g.contains(Point(x,y)):tryat(x,y,rnd.uniform(.7,1.35))
    print('trees',len(trees),'mapped',real)
    # ground without the embankment, which is built separately
    def ground(x,y):
        p=Point(x,y);d=eb.distance(p)
        if d>45:return H(x,y)
        s=eb.project(p);q=eb.interpolate(s);i=min(len(N)-1,int(s/step));n=N[i];sg=1 if (x-q.x)*n[0]+(y-q.y)*n[1]>0 else -1
        a=H(q.x+n[0]*45*sg,q.y+n[1]*45*sg);b=H(q.x-n[0]*45*sg,q.y-n[1]*45*sg);t=.5+.5*d/45;return a*t+b*(1-t)
    # ---------- tiles
    I=lambda v,o:int(round((v-o)*10))
    def ring(c,ox,oy):
        o=[];px=py=0
        for x,y in c:
            a,b=I(x,ox),I(y,oy);o+=[a-px,b-py];px,py=a,b
        return o
    tiles={}
    x0,y0,x1,y1=zone.bounds
    for i in range(math.floor((XW-OX)/TILE),math.ceil((XE-OX)/TILE)):
        for j in range(math.floor((y0-OY)/TILE),math.ceil((y1-OY)/TILE)):
            ox,oy=OX+i*TILE,OY+j*TILE
            if zone.intersects(box(ox,oy,ox+TILE,oy+TILE)):tiles[i,j]=dict(i=i,j=j,b=[],r=[],g=[],t=[],p=[],e=[int(round(ground(ox+u*25,oy+v*25)*10)) for v in range(17) for u in range(17)])
    def cell(x,y):return tiles.get((math.floor((x-OX)/TILE),math.floor((y-OY)/TILE)))
    for g,h,home,rc in B:
        c=g.centroid;t=cell(c.x,c.y)
        if not t:continue
        ox,oy=OX+t['i']*TILE,OY+t['j']*TILE;hh=int(round(min(h,70)*10))
        if rc:t['b'].append([hh,int(home),int(round(rc[0]*1000))]+[v for x,y,w,d in rc[1] for v in(I(x,ox),I(y,oy),int(w*10),int(d*10))])
        else:
            s=g.simplify(.6);q=list(shapely.orient_polygons(s).exterior.coords)[:-1];t['b'].append([hh,2]+ring(q,ox,oy))
    for x,y,s in trees:
        t=cell(x,y)
        if t:t['t']+=[I(x,OX+t['i']*TILE),I(y,OY+t['j']*TILE),int(s*10)]
    order=['service','unknown','residential','living_street','unclassified','tertiary','secondary','primary','trunk','motorway']
    roads.sort(key=lambda r:order.index(r[0]))
    for (i,j),t in tiles.items():
        ox,oy=OX+i*TILE,OY+j*TILE;bx=box(ox-14,oy-14,ox+TILE+14,oy+TILE+14)
        for k,g in G:
            if g.intersects(bx):
                for p in shapely.get_parts(g.intersection(bx)):
                    if p.geom_type=='Polygon' and p.area>20:t['g'].append([k]+ring(list(p.simplify(.8).exterior.coords)[:-1],ox,oy))
        for lst,k0 in((drives,0),(roads,1)):
            for c,g,w in lst:
                if g.intersects(bx):
                    for p in shapely.get_parts(g.intersection(bx)):
                        if p.geom_type=='LineString':t['r'].append([int(w*10),k0 if c not in('secondary','primary','trunk','motorway','tertiary') else 2]+ring(p.simplify(.5).coords,ox,oy))
        for g in walks:
            if g.intersects(bx):
                for p in shapely.get_parts(g.intersection(bx)):
                    if p.geom_type=='LineString' and p.length>4:t['r'].append([16,3]+ring(p.simplify(.5).coords,ox,oy))
        for g in pools:
            c=g.centroid
            if box(ox,oy,ox+TILE,oy+TILE).contains(c):t['p']+=[I(c.x,ox),I(c.y,oy),int(math.sqrt(g.area)*5)]
    line=lambda p:ring(p,OX,OY)
    out=dict(origin=[OX,OY],tile=TILE,eb=line(EB),wb=line(WB),step=step,top=[int(round(v*10)) for v in top],side=[int(round(v*10)) for v in side],
        bed=[[int(round(a*10)),int(round(b*10))] for a,b in bed],up=[int(v) for v in up],bridges=[[round(a,1),round(b,1)] for a,b in m],
        tracks=[line(t) for t in tracks],plats=[[n]+line(list(shapely.orient_polygons(g).exterior.coords)[:-1]) for n,g in plats],
        stops=[[n,I(x,OX),I(y,OY)] for n,x,y in stops if eb.distance(Point(x,y))<150],tiles=list(tiles.values()))
    json.dump(out,open(OUT,'w'),separators=(',',':'))
    import gzip;print(len(tiles),'tiles',round(os.path.getsize(OUT)/1e6,2),'MB,',round(len(gzip.compress(open(OUT,'rb').read()))/1e6,2),'MB sent')
