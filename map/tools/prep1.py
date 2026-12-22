# GTFS -> shapes (metres along track), stops-by-shape, coloured track lines
import csv,json,math,collections
G='/home/user/gtfs/';rd=lambda f:list(csv.DictReader(open(G+f,encoding='utf-8-sig')))
KX=111320*math.cos(math.radians(40.78));KY=111132
xy=lambda la,lo:((lo+73)*KX,(la-40.7)*KY)
stops={s['stop_id']:s for s in rd('stops.txt')}
sh=collections.defaultdict(list)
for r in rd('shapes.txt'): sh[r['shape_id']].append((int(r['shape_pt_sequence']),float(r['shape_pt_lat']),float(r['shape_pt_lon'])))
trips={t['trip_id']:t for t in rd('trips.txt')}
st=collections.defaultdict(list)
for r in rd('stop_times.txt'): st[r['trip_id']].append((int(r['stop_sequence']),r['stop_id']))
def dp(P,eps):
    keep={0,len(P)-1};S=[(0,len(P)-1)]
    while S:
        a,b=S.pop();ax,ay=P[a];bx,by=P[b];dx,dy=bx-ax,by-ay;L=math.hypot(dx,dy) or 1e-9;m=0;mi=None
        for i in range(a+1,b):
            px,py=P[i];t=max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L/L));d=math.hypot(px-ax-t*dx,py-ay-t*dy)
            if d>m:m=d;mi=i
        if m>eps: keep.add(mi);S+=[(a,mi),(mi,b)]
    return sorted(keep)
shapes={};bystop=collections.defaultdict(set);sroute=collections.defaultdict(collections.Counter)
for t,s in st.items():
    k=trips[t]['shape_id'];bystop[k]|={x for _,x in s};sroute[k][trips[t]['route_id']]+=1
out=[];idx={}
for k,p in sh.items():
    if k not in bystop: continue
    p.sort();P=[xy(a,b) for _,a,b in p];kp=dp(P,2.5);Q=[P[i] for i in kp];cum=[0]
    for a,b in zip(Q,Q[1:]):cum.append(cum[-1]+math.dist(a,b))
    sd={}
    for s in bystop[k]:
        x,y=xy(float(stops[s]['stop_lat']),float(stops[s]['stop_lon']));best=(1e9,0)
        for i,(a,b) in enumerate(zip(Q,Q[1:])):
            dx,dy=b[0]-a[0],b[1]-a[1];L2=dx*dx+dy*dy or 1e-9;u=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/L2));d=math.hypot(x-a[0]-u*dx,y-a[1]-u*dy)
            if d<best[0]:best=(d,cum[i]+u*(cum[i+1]-cum[i]))
        if best[0]>150:print('far',k,stops[s]['stop_name'],round(best[0]))
        sd[s]=round(best[1])
    idx[k]=len(out);out.append(dict(p=[[round(p[i][2],5),round(p[i][1],5)] for i in kp],s=sd,len=cum[-1]))
# check stop-order matching reproduces the right shape
def match(seq):
    c=[]
    for i,o in enumerate(out):
        d=[o['s'].get(s) for s in seq]
        if None not in d and all(b>a for a,b in zip(d,d[1:])): c.append((o['len'],i))
    return min(c)[1] if c else None
bad=0;diff=0
for t,s in st.items():
    seq=[x for _,x in sorted(s)];m=match(seq)
    if m is None: bad+=1;print('nomatch',t,[stops[x]['stop_name'] for x in seq][:4]) if bad<5 else 0
    elif abs(out[m]['len']-out[idx[trips[t]['shape_id']]]['len'])>300: diff+=1
print('shapes',len(out),'pts',sum(len(o['p']) for o in out),'trips',len(st),'nomatch',bad,'different length',diff)
# colours
cell=lambda x,y:(int(x//60),int(y//60))
rg=collections.defaultdict(set);R={'1','2','3','4','5','6','7','8','9','10','13'}
dense={k:[xy(a,b) for _,a,b in p] for k,p in sh.items() if k in bystop}
def dens(P):
    o=[]
    for a,b in zip(P,P[1:]):
        n=max(1,int(math.dist(a,b)//30));o+=[(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(n)]
    return o+[P[-1]]
for k in dense:
    dense[k]=dens(dense[k])
    for r,n in sroute[k].items():
        if r in R and n>=4:
            for x,y in dense[k]: rg[cell(x,y)].add(r)
def near(x,y):
    a,b=cell(x,y);s=set()
    for i in(-1,0,1):
        for j in(-1,0,1): s|=rg.get((a+i,b+j),set())
    return s
def col(x,y):
    s=near(x,y)
    if '4' in s:s-={'13'}
    if '1' in s:s-={'5'}
    return next(iter(s)) if len(s)==1 else '0'
done=set();lines=[]
for k in sorted(dense,key=lambda k:-sum(sroute[k].values())):
    run=[];rc=None;new=set();prev=None
    def flush():
        global run
    for x,y in dense[k]:
        c=cell(x,y);seen=any((c[0]+i,c[1]+j) in done for i in(-1,0,1) for j in(-1,0,1));new.add(c)
        q=None if seen else col(x,y)
        if q!=rc:
            if run and rc is not None: run.append((x,y));lines.append((rc,run))
            run=[prev,(x,y)] if prev and q is not None else [(x,y)];rc=q
        elif q is not None: run.append((x,y))
        prev=(x,y)
    if run and rc is not None and len(run)>1: lines.append((rc,run))
    done|=new
L=[]
for c,r in lines:
    if sum(math.dist(a,b) for a,b in zip(r,r[1:]))<90: continue
    kp=dp(r,3);L.append([c,[[round(r[i][0]/KX-73,5),round(r[i][1]/KY+40.7,5)] for i in kp]])
print('lines',len(L),collections.Counter(c for c,_ in L))
served=set().union(*bystop.values())
S={i:[s['stop_name'],round(float(s['stop_lon']),5),round(float(s['stop_lat']),5)] for i,s in stops.items() if i in served}
for o in out:o['len']=round(o['len'])
rt={r['route_id']:[r['route_long_name'],'#'+r['route_color']] for r in rd('routes.txt')}
json.dump(dict(stops=S,routes=rt,shapes=out,lines=L),open('/home/user/rail.json','w'),separators=(',',':'),ensure_ascii=False)
