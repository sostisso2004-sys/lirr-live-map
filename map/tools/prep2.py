import json,math,time,numpy as np,pyarrow.parquet as pq,shapely as S,shapely.ops
from shapely.geometry import box,LineString,MultiPolygon
T=time.time();log=lambda *a:print(round(time.time()-T),*a,flush=True)
A=np.array([84310.,111132.]);BB=box(-74.12,40.48,-71.80,41.33)
rail=json.load(open('rail.json'))
rd=lambda n:pq.read_table(n+'.pq')
def geo(t):return S.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
def scale(g):return S.transform(g,lambda c:c*A)
def polys(g):
    for p in S.get_parts(S.get_parts(g)).tolist():
        if p.geom_type=='Polygon' and not p.is_empty: yield p
def enc(c):
    q=np.round(np.asarray(c)/A*1e5).astype(int);k=np.r_[True,np.any(np.diff(q,axis=0)!=0,axis=1)];q=q[k]
    return np.r_[q[:1],np.diff(q,axis=0)].ravel().tolist()
def ep(p,hole=2000):return [enc(p.exterior.coords)]+[enc(i.coords) for i in p.interiors if S.area(S.polygons(i))>hole]
BS=scale(np.array([BB]))[0];S.prepare(BS)
tracks=scale(np.array([LineString(s['p']) for s in rail['shapes']]))
tu=S.union_all(tracks);near=S.simplify(S.buffer(tu,900),20);tight=S.simplify(S.buffer(tu,230),10);S.prepare(near);S.prepare(tight)
log('corridor')
out={}
def area(g,tol,mn):
    g=g[np.isin(S.get_type_id(g),[3,6])];g=scale(S.make_valid(g));g=S.intersection(g,BS)
    u=S.union_all(g,grid_size=1);u=S.simplify(u,tol)
    return [ep(p) for p in polys(np.array([u])) if p.area>mn]
BSS=BS;BS=scale(np.array([box(-75.1,40.0,-70.9,41.85)]))[0];t=rd('land2');out['land']=area(geo(t),14,4000);BS=BSS;log('land',len(out['land']))
t=rd('water');c=np.array(t['class'].to_pylist(),dtype=object);s=np.array(t['subtype'].to_pylist(),dtype=object)
g=geo(t);m=~np.isin(c,['swimming_pool','bay','cape','basin','wastewater','ocean','sea','strait','shoal','fairway'])&(s!='physical')&(s!='ocean')
g=g[m];g=g[S.area(g)>1.2e-6];out['water']=area(g,8,9000);log('water',len(out['water']))
t=rd('use');s=np.array(t['subtype'].to_pylist(),dtype=object);c=np.array(t['class'].to_pylist(),dtype=object);g=geo(t)
m=((s=='park')|(c=='golf_course')|(c=='nature_reserve')|(c=='cemetery'));g=g[m];g=g[S.area(g)>5e-6]
out['park']=area(g,14,40000);log('park',len(out['park']))
def lines(g,tol):
    g=scale(g[S.get_type_id(g)==1]);r=S.line_merge(S.multilinestrings(g)) if len(g) else None
    return [enc(l.coords) for l in S.simplify(S.get_parts(r),tol) if l.length>25]
t=rd('road');c=np.array(t['class'].to_pylist(),dtype=object);g=geo(t)
out['r1']=lines(g[np.isin(c,['motorway','trunk'])],8);out['r2']=lines(g[c=='primary'],8)
t=rd('road2');c=np.array(t['class'].to_pylist(),dtype=object);g=geo(t);gs=scale(g)
k=S.intersects(near,gs);out['r3']=lines(g[k&(c!='residential')],4);out['r4']=lines(g[k&(c=='residential')],4);log('roads',*[len(out[x]) for x in('r1','r2','r3','r4')])
t=rd('allb');b=t['bbox'].combine_chunks();cx=(b.field('xmin').to_numpy()+b.field('xmax').to_numpy())/2*A[0];cy=(b.field('ymin').to_numpy()+b.field('ymax').to_numpy())/2*A[1]
h=np.nan_to_num(t['height'].to_numpy(zero_copy_only=False).astype(float),nan=0)
kt=S.contains_xy(tight,cx,cy);k=np.nonzero((kt)|(h>=45))[0]
g=scale(S.from_wkb(t['geometry'].take(k).to_numpy(zero_copy_only=False)));ar=S.area(g);kk=(ar>70);g=S.simplify(g[kk],1.5);hh=h[k][kk];ar=ar[kk]
B=[]
for p,z,a in zip(g,hh,ar):
    for q in polys(np.array([p])): B.append([int(round(z)) if z else (7 if a<400 else 9)]+enc(q.exterior.coords))
out['bld']=B;log('bld',len(B))
for k,v in out.items(): print(k,len(v),round(len(json.dumps(v,separators=(',',':')))/1e6,2),'MB')
json.dump(out,open('base.json','w'),separators=(',',':'))
