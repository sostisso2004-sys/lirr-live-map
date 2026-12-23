// Turns feed reports into a position along the track at any moment.
const KX=111320*Math.cos(40.78*Math.PI/180),KY=111132;
const SHAPES=RAIL.shapes.map(s=>{
  const p=s.p,n=p.length,x=new Float64Array(n),y=new Float64Array(n),c=new Float64Array(n);
  for(let i=0;i<n;i++){x[i]=(p[i][0]+73)*KX;y[i]=(p[i][1]-40.7)*KY;if(i)c[i]=c[i-1]+Math.hypot(x[i]-x[i-1],y[i]-y[i-1])}
  const k=s.len/c[n-1];for(let i=0;i<n;i++)c[i]*=k;
  return{x,y,c,n,len:s.len,stops:s.s};
});
const matchCache=new Map();
function matchShape(ids){ // shortest track path that passes these stations in this order
  const key=ids.join();if(matchCache.has(key))return matchCache.get(key);
  let best=null;
  for(const s of SHAPES){let last=-1,ok=true;for(const id of ids){const d=s.stops[id];if(d===undefined||d<=last){ok=false;break}last=d}if(ok&&(!best||s.len<best.len))best=s}
  matchCache.set(key,best);return best;
}
function pointAt(s,d,out){
  d=Math.max(0,Math.min(s.len,d));let lo=0,hi=s.n-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(s.c[m]<=d)lo=m;else hi=m}
  const u=(d-s.c[lo])/((s.c[hi]-s.c[lo])||1);
  out.x=s.x[lo]+(s.x[hi]-s.x[lo])*u;out.y=s.y[lo]+(s.y[hi]-s.y[lo])*u;return out;
}
function project(s,lon,lat,from,to){ // nearest point on the track, between two distances
  const x=(lon+73)*KX,y=(lat-40.7)*KY;let bd=1e18,at=from;
  for(let i=1;i<s.n;i++){
    if(s.c[i]<from||s.c[i-1]>to)continue;
    const dx=s.x[i]-s.x[i-1],dy=s.y[i]-s.y[i-1],l=dx*dx+dy*dy||1e-9,u=Math.max(0,Math.min(1,((x-s.x[i-1])*dx+(y-s.y[i-1])*dy)/l));
    const d=Math.hypot(x-s.x[i-1]-u*dx,y-s.y[i-1]-u*dy);if(d<bd){bd=d;at=s.c[i-1]+u*(s.c[i]-s.c[i-1])}
  }
  return{off:bd,at:Math.max(from,Math.min(to,at))};
}
const DWELL=30;
function planTrain(t,now){ // -> null when the train is not running at the moment
  if(t.canceled||t.stops.length<2)return null;
  const shape=matchShape(t.stops.map(s=>s.id));if(!shape)return null;
  const S=t.stops.map(s=>({...s,d:shape.stops[s.id]})),n=S.length-1,end=S[n],v=t.veh,start=S[0].dep;
  if(!v&&(!start||start>now||!end.arr))return null;
  let i=v?S.findIndex(s=>s.id===v.stop):-1;
  const w=[];let waiting=false;
  if(v&&i>=0){
    if(i===n&&(v.status===1||(end.arr&&end.arr<now))&&now-Math.max(end.arr,v.status===1?0:v.time)>90)return null;
    if(i===0&&(v.status!==1||!start||start>now)){
      if(start&&(start-now>600||now-start>2400))return null;
      waiting=true;w.push([now,S[0].d]);
    }else{
      if(now-v.time>2700&&!(S[i].arr>now))return null;
      let d=S[i].d;
      if(v.status!==1&&i>0){
        const p=v.lat!=null?project(shape,v.lon,v.lat,S[i-1].d,S[i].d):{off:1e9};
        if(p.off<800)d=p.at;else d=null;
      }
      if(d!=null)w.push([v.time,d]);
      if(v.status===1&&i<n)w.push([Math.max(S[i].dep,S[i].arr+DWELL,v.time+(i?DWELL:0)),d]);
    }
  }
  if(!waiting){
    const from=w.length?w[w.length-1][1]:-1;
    for(const s of S){
      if(s.d<=from+1&&w.length)continue;
      const a=s.arr||s.dep;if(!a)continue;
      const prev=w.length?w[w.length-1]:null,at=prev?Math.max(a,prev[0]+(s.d-prev[1])/45):a;
      w.push([at,s.d]);if(s!==end)w.push([Math.max(at+DWELL,s.dep),s.d]);
    }
    if(!w.length)return null;
    if(!v&&now>w[w.length-1][0]+90)return null;
  }
  return{id:t.id,date:t.date,lead:v?v.lead:"",num:t.id.split("_")[2]||t.id,route:t.route,shape,S,w,waiting,fix:v?v.time:0};
}
function distAt(plan,now){
  const w=plan.w;if(now<=w[0][0])return w[0][1];
  for(let i=1;i<w.length;i++)if(now<w[i][0]){
    const[a,x]=w[i-1],[b,y]=w[i];if(y===x)return x;
    const u=(now-a)/(b-a),e=u*u*(3-2*u);return x+(y-x)*(.55*u+.45*e);
  }
  return w[w.length-1][1];
}
// between stations: speed up, cruise, slow down, using the same live times as the map
function smoothAt(plan,t){
  const w=plan.w,A=.85;if(t<=w[0][0])return w[0][1];
  for(let i=1;i<w.length;i++)if(t<w[i][0]){
    const[a,x]=w[i-1],[b,y]=w[i],D=y-x,T=b-a,u=t-a;if(D<1||T<=0)return x;
    const rest=i>1?w[i-1][1]-w[i-2][1]<1:x===plan.S[0].d;let v,r;
    if(rest){const q=T*T-4*D/A;r=q>0?(T-Math.sqrt(q))/2:T/2;v=D/(T-r);const c=v/r;if(u<r)return x+c*u*u/2;if(u>T-r)return y-c*(T-u)**2/2;return x+v*(u-r/2)}
    const q=T*T-2*D/A;if(q>0){v=A*(T-Math.sqrt(q));r=v/A}else{r=T;v=2*D/T}if(u>T-r)return y-(v/r)*(T-u)**2/2;return x+v*u;
  }
  return w[w.length-1][1];
}
