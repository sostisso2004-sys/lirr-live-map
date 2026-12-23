"use strict";
// Driver's view: rides a real live train through the 3D world. Loaded only when someone opens it.
// Uses the map's own live data (window.lirr) and track helpers (distAt, pointAt, SHAPES).
{
const $=s=>document.querySelector("#ride3d "+s),V=THREE.Vector3,small=Math.min(innerWidth,innerHeight)<600;
const CAR=25.9,EYE=2.75,now=()=>Date.now()/1000,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let W=null,R=null,cam=null,open=false,train=null,view="cab",night=false,yaw=0,pitch=0,zoom=1,touched=0,pos=null,last=0,slow=0,skip=0,forced=null,ended="",hud=0,fleet=null;
const root=document.createElement("section");root.id="ride3d";root.setAttribute("aria-label","3D ride");
root.innerHTML=`<canvas tabindex="0" aria-label="3D view. Drag to look around."></canvas><p class="load" role="status">Building the 3D world</p>
<div class="head"><strong class="to"></strong><span class="tn"></span></div><button class="x" aria-label="Close the 3D ride">&#215;</button>
<div class="dash"><div class="spd"><b>0</b><span>mph</span></div><div class="nx"><strong></strong><span></span></div><div class="btn"><button class="view"></button><button class="sun"></button><button class="swap">Next train</button></div></div>
<p class="note">Live train positions, speed worked out from station times. Real buildings, tracks and terrain; colors, windows, parked cars and most trees are filled in. &copy; OpenStreetMap contributors, Overture Maps</p>`;
document.body.append(root);

/* ---------- live trains on this stretch ---------- */
const maps=new Map();
function onStretch(shape){ // distance along the feed's route -> distance along our track, or null when it never comes here
  if(maps.has(shape))return maps.get(shape);
  const q={x:0,y:0},[OX,OY]=W.origin,o=[],step=20;let a=null;
  for(let d=0;d<=shape.len;d+=step){pointAt(shape,d,q);const x=q.x-OX,y=q.y-OY;if(x<W.x0-100||x>W.x1+100||Math.abs(y)>1500){continue}
    const n=W.eb.near(x,y);if(n.d<45)o.push([d,n.s,x,y])}
  if(o.length>40){
    const east=o[o.length-1][1]>o[0][1],t=east?W.eb:W.wb,k=[];let run=[];
    for(const[d,,x,y]of o){const n=t.near(x,y);if(run.length&&(d-run[run.length-1][0]>step*2||n.s<run[run.length-1][1]-15)){if(run.length>k.length)k.splice(0,1e9,...run);run=[]}run.push([d,n.s])}
    if(run.length>k.length)k.splice(0,1e9,...run);
    if(k.length>40){ // line the stops up with the middle of the platforms
      const fix=[];for(const c of W.centers){const p=t.near(c.x,c.y).s,st=W.stops.find(s=>s[0]===c.name);if(!st)continue;const g=t.near(st[1]/10,st[2]/10).s;if(!fix.some(f=>f[0]===g))fix.push([g,p-g])}
      fix.sort((a,b)=>a[0]-b[0]);const off=s=>{if(!fix.length)return 0;if(s<=fix[0][0])return fix[0][1];for(let i=1;i<fix.length;i++)if(s<fix[i][0])return fix[i-1][1]+(fix[i][1]-fix[i-1][1])*(s-fix[i-1][0])/(fix[i][0]-fix[i-1][0]);return fix[fix.length-1][1]};
      a={t,east,k:k.map(([d,s])=>[d,s+off(s)]),d0:k[0][0],d1:k[k.length-1][0]};
    }
  }
  maps.set(shape,a);return a;
}
const along=(m,d)=>{const k=m.k;if(d<=k[0][0])return k[0][1]-(k[0][0]-d);let lo=0,hi=k.length-1;if(d>=k[hi][0])return k[hi][1]+d-k[hi][0];while(hi-lo>1){const c=lo+hi>>1;k[c][0]<=d?lo=c:hi=c}return k[lo][1]+(k[hi][1]-k[lo][1])*(d-k[lo][0])/(k[hi][0]-k[lo][0])};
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
const lengthOf=t=>{const c=lirr.carsOf(t.plan);return c?c.length:8};
function here(t,when=now()){const m=onStretch(t.plan.shape);if(!m)return null;const d=smoothAt(t.plan,when);return d>=m.d0-5&&d<=m.d1+5?{m,d,s:along(m,d)}:null}
function choose(skipId){ // the train with the longest ride left; one just skipped goes to the back
  const l=[...lirr.trains.values()].map(t=>({t,h:here(t)})).filter(x=>x.h&&x.h.m.d1-x.h.d>250).sort((a,b)=>(a.t.plan.id===skipId)-(b.t.plan.id===skipId)||(b.h.m.d1-b.h.d)-(a.h.m.d1-a.h.d));return l;
}
function soon(){let best=null;for(const t of lirr.trains.values()){const m=onStretch(t.plan.shape);if(!m)continue;const d=smoothAt(t.plan,now());if(d>=m.d0-5)continue;const w=t.plan.w;if(w[w.length-1][1]<m.d0+100)continue;
  let lo=now(),hi=w[w.length-1][0];for(let i=0;i<24;i++){const c=(lo+hi)/2;smoothAt(t.plan,c)<m.d0?lo=c:hi=c}if(!best||hi<best.at)best={t,at:hi}}return best}
function board(t){train=t?t.plan.id:null;pos=null;yaw=pitch=0;zoom=1;ended="";hud=0;if(t)skip=t.plan.id}

/* ---------- cars ---------- */
function carGeo(kind){
  const M=new W.Mesh(),c=W.rgb,ST=c("#c4c8ca"),BLUE=c("#1f4f9e"),YEL=c("#f2c51d"),BLK=c("#15181b"),RF=c("#8d9396"),L=CAR/2-.25,H=kind==="double"?4.35:3.75,Y=1.5,y0=.95;
  const side=(z0,z1,col,k,s=1)=>{for(const q of[-1,1])M.quad([-L,q*Y,z0],[L,q*Y,z0],[L,q*Y,z1],[-L,q*Y,z1],col,[0,z0,2*L,z0,2*L,z1,0,z1],s,k,[0,q,0])};
  const strip=(x0,x1,z0,z1,col,k,e=.03)=>{for(const q of[-1,1])M.quad([x0,q*(Y+e),z0],[x1,q*(Y+e),z0],[x1,q*(Y+e),z1],[x0,q*(Y+e),z1],col,null,1,k,[0,q,0])};
  if(kind==="engine"){side(y0,H-.35,c("#d9dcdc"),0);strip(-L,L,y0,1.55,BLUE,0);strip(-L,L,1.55,1.72,YEL,0);strip(L-2.6,L-1.2,2.35,3.05,BLK,9);for(let x=-L+2;x<L-4;x+=2.2)strip(x,x+1.5,2.1,3,c("#6f777b"),0)}
  else{
    side(y0,H-.35,ST,10);strip(-L,L,y0+.12,y0+.3,BLUE,0);
    const win=(z0,z1)=>{for(let x=-L+1.1;x<L-1.6;x+=1.72)strip(x,x+1.38,z0,z1,BLK,9)};
    if(kind==="double"){win(1.35,2.05);win(2.75,3.45);strip(-L,L,2.3,2.45,YEL,0)}
    else{strip(-L,L,2,2.98,BLK,0,.015);win(2.1,2.88);for(const x of[-6.4,6.4]){strip(x-.72,x+.72,y0+.1,3.15,c("#a9afb2"),10,.03);for(const w of[-.36,.36])strip(x+w-.24,x+w+.24,2.05,2.9,BLK,9,.04)}}
  }
  // roof with sloped shoulders
  for(const q of[-1,1])M.quad([-L,q*Y,H-.35],[L,q*Y,H-.35],[L,q*(Y-.45),H],[-L,q*(Y-.45),H],RF,null,0,10,[0,q*.6,.8]);M.quad([-L,-Y+.45,H],[L,-Y+.45,H],[L,Y-.45,H],[-L,Y-.45,H],RF,null,0,0,[0,0,1]);
  if(kind!=="double")for(const x of[-7,4])M.box(x,-.8,H,x+3.4,.8,H+.22,c("#73797c"));
  for(const s of[-1,1]){ // ends
    const f=(y,z)=>[s*L,y,z],F=(a,b,z0,z1,col,k,e)=>M.quad([s*(L+e),a,z0],[s*(L+e),b,z0],[s*(L+e),b,z1],[s*(L+e),a,z1],col,null,1,k,[s,0,0]);
    F(-Y,Y,y0,H-.35,kind==="engine"?YEL:c("#2a2f33"),0,0);M.quad(f(-Y,H-.35),f(Y,H-.35),f(Y-.45,H),f(-Y+.45,H),c("#2a2f33"),null,0,0,[s,0,0]);
    if(kind!=="double"){F(-1.3,-.45,2.1,3.05,BLK,9,.02);F(.45,1.3,2.1,3.05,BLK,9,.02);F(-.36,.36,1.05,3.05,c("#7f878a"),10,.02);F(-.24,.24,2.1,2.9,BLK,9,.03);F(-1.4,1.4,1.3,1.5,YEL,0,.015)}
  }
  M.box(-L+1,-1.15,.55,L-1,1.15,y0,c("#2b2e30"));for(const x of[-8.6,8.6])for(const d of[-1.2,1.2])for(const y of[-.8,.72])M.box(x+d-.42,y,0,x+d+.42,y+.09,.84,c("#4a4643"));
  return M.geo();
}
function makeFleet(){
  const f={};for(const k of["single","double","engine"]){const m=new THREE.InstancedMesh(carGeo(k),W.mat,120);m.frustumCulled=false;m.count=0;W.scene.add(m);f[k]=m}
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(3*160),3));g.setAttribute("tint",new THREE.BufferAttribute(new Float32Array(3*160),3));
  f.eyes=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:"attribute vec3 tint;varying vec3 c;varying float m;void main(){c=tint;vec4 p=modelViewMatrix*vec4(position,1.);m=length(p.xyz);gl_PointSize=clamp(900./m,3.,120.);gl_Position=projectionMatrix*p;}",fragmentShader:"varying vec3 c;varying float m;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*(pow(max(0.,1.-d),3.)*.8+smoothstep(.25,.12,d))*exp(-m/900.),1.);}"}));f.eyes.frustumCulled=false;W.scene.add(f.eyes);return f;
}
const mtx=new THREE.Matrix4(),X=new V(),Y=new V(),Z=new V(),P=new V();
function drawTrain(t,m,center,hide){
  const cars=lirr.carsOf(t.plan)||Array.from({length:8},()=>({})),n=cars.length,front=center+n*CAR/2;
  cars.forEach((c,i)=>{
    if(hide&&i===0)return;const f=front-i*CAR-4.2,r=front-(i+1)*CAR+4.2;if(f<0||r>m.t.len||r<0||f>m.t.len)return;
    const a=W.at(m.t,f),b=W.at(m.t,r),za=W.zOn(m.t,f),zb=W.zOn(m.t,r);X.set(a.x-b.x,a.y-b.y,za-zb).normalize();if(c.engine&&i===n-1&&n>1)X.negate();Y.set(-X.y,X.x,0).normalize();Z.crossVectors(X,Y);P.set((a.x+b.x)/2,(a.y+b.y)/2,(za+zb)/2);
    const k=fleet[c.engine?"engine":c.double?"double":"single"];if(k.count>=120)return;mtx.makeBasis(X,Y,Z).setPosition(P);k.setMatrixAt(k.count++,mtx);
  });
  const e=fleet.eyes.geometry,p=e.attributes.position,q=e.attributes.tint;
  for(const[d,c]of[[front+.1,[1,.93,.75]],[front-n*CAR-.1,[.9,.08,.05]]]){if(d<0||d>m.t.len||hide&&c[1]>.5)continue;const a=W.at(m.t,d),z=W.zOn(m.t,d);for(const o of[-.95,.95]){if(fleet.eyes.n>=160)return;p.setXYZ(fleet.eyes.n,a.x-a.dy*o,a.y+a.dx*o,z+1.75);q.setXYZ(fleet.eyes.n++,...c.map(v=>v*(night?1:.45)))}}
}

/* ---------- each frame ---------- */
const name=id=>RAIL.stops[id][0],mins=s=>s<45?"arriving now":Math.max(1,Math.round(s/60))+" min";
function text(s,v){const e=$(s);if(e.textContent!==v)e.textContent=v}
function drawHud(t,h){
  text(".view",view==="cab"?"Outside view":"Driver's view");text(".sun",night?"Day":"Night");
  if(!t){root.style.removeProperty("--c");text(".to",ended||"Waiting for a train");const n=soon();text(".tn","");text(".spd b","0");
    text(".nx strong",n?`Next train: ${name(n.t.plan.S.at(-1).id)}, ${mins(n.at-now())}`:"No train is on this stretch right now");text(".nx span",n?"You'll board it when it gets here":"This stretch runs from Valley Stream to Freeport");$(".swap").hidden=!choose().length;return}
  const S=t.plan.S,late=lirr.lateBy(t),c=lirr.ink(t.plan.route);root.style.setProperty("--c",c);
  text(".to","to "+name(S.at(-1).id));text(".tn",`${RAIL.routes[t.plan.route]?.[0]||""}, train ${t.plan.num}`);
  text(".spd b",String(Math.round((pos?.v||0)*2.23694)));
  const n=S.find(s=>s.d>h.d+40),at=S.find(s=>Math.abs(s.d-h.d)<=40),last=h.m.d1-h.d<700;
  text(".nx strong",at&&pos.v<1?"At "+name(at.id):n?`Next stop ${name(n.id)}, ${mins((n.arr||n.dep)-now())}`:"Last stop");
  text(".nx span",last&&n&&n.d>h.m.d1?"The 3D world ends just ahead":late>=1?`Running ${late} min late`:"On time");$(".nx span").classList.toggle("bad",late>=6);
  $(".swap").hidden=choose().filter(x=>x.t.plan.id!==t.plan.id).length<1;
}
const eye=new V(),aim=new V(),want=new V();
function frame(ms){
  if(!open)return;requestAnimationFrame(frame);
  const dt=Math.min(.25,(ms-last)/1000||.016);last=ms;
  slow=slow*.97+dt*.03;if(slow>.045&&ms-R.t0>9000){R.t0=ms;slow=.02;const p=R.getPixelRatio();if(p>.8){R.setPixelRatio(Math.max(.75,p*.75));size()}}
  let t=train&&lirr.trains.get(train),h=t&&here(t);
  if(train&&!h){ended=t?"End of the 3D stretch":"That train has finished";board(null)}
  if(!train){const c=choose(skip);if(c.length&&(!ended||c[0].t.plan.id!==skip)&&(!ended||ms-(R.end??=ms)>5000)){board(c[0].t);t=c[0].t;h=c[0].h;R.end=undefined}}
  let bx,by;
  if(h){
    const g=here(t,now()+1),vt=g?Math.max(0,g.s-h.s):0;
    if(!pos||pos.m!==h.m||Math.abs(h.s-pos.s)>500)pos={s:h.s,v:vt,m:h.m};
    const go=clamp(vt+(h.s-pos.s)/5,0,45);pos.v+=clamp(go-pos.v,-1.7*dt,1.3*dt);if(pos.v<.05&&go<.05)pos.v=0;pos.s+=pos.v*dt;
    const n=lengthOf(t),front=clamp(pos.s+n*CAR/2,0,h.m.t.len-1);
    if(Date.now()-touched>4000&&view==="cab"){yaw*=Math.exp(-dt*1.6);pitch*=Math.exp(-dt*1.6)}
    const a=W.at(h.m.t,front-2),z=W.zOn(h.m.t,front-2);
    if(view==="cab"){
      const f=W.at(h.m.t,front+22),zf=W.zOn(h.m.t,front+22),b=Math.atan2(f.y-a.y,f.x-a.x)+yaw,q=pitch+(zf-z)/24-.035,sw=Math.sin(ms/410)*.006*Math.min(1,pos.v/20);
      eye.set(a.x+a.dx*1.9,a.y+a.dy*1.9,z+EYE+sw);aim.set(eye.x+Math.cos(b)*Math.cos(q),eye.y+Math.sin(b)*Math.cos(q),eye.z+Math.sin(q));R.warm=0;
    }else{
      const c=W.at(h.m.t,clamp(front-30,0,h.m.t.len)),cz=W.zOn(h.m.t,clamp(front-30,0,h.m.t.len)),b=Math.atan2(c.dy,c.dx)+Math.PI+.55+yaw,q=clamp(.3-pitch,.05,1.3),r=62*zoom;
      want.set(c.x+Math.cos(b)*Math.cos(q)*r,c.y+Math.sin(b)*Math.cos(q)*r,cz+2+Math.sin(q)*r);aim.set(c.x,c.y,cz+3);if(R.warm){eye.lerp(want,1-Math.exp(-dt*5))}else{eye.copy(want);R.warm=1}
    }
    W.U.headP.value.set(a.x,a.y,z+2.2);W.U.headD.value.set(a.dx,a.dy,-.05).normalize();W.U.head.value=night?.95:0;bx=a.x;by=a.y;
  }else{ // no train: look over Rockville Centre until one comes
    const c=W.home,b=ms/26000+yaw;eye.set(c.x+Math.cos(b)*150,c.y+Math.sin(b)*150,c.z+48);aim.set(c.x,c.y,c.z);W.U.head.value=0;bx=c.x;by=c.y;
  }
  const missing=W.around(bx,by,R.ready?5:40);if(!R.ready&&missing<1){R.ready=true;root.classList.add("on");R.t0=ms;slow=.02}
  for(const k of["single","double","engine"])fleet[k].count=0;fleet.eyes.n=0;
  // The live data doesn't say which of several side-by-side tracks a train is on, so where two would overlap only one is drawn
  const drawn=[],put=(o,m,s,hide)=>{const n=lengthOf(o)*CAR/2;if(drawn.some(d=>d.t===m.t&&Math.abs(d.s-s)<d.n+n+12))return;drawn.push({t:m.t,s,n});drawTrain(o,m,s,hide)};
  if(h)put(t,h.m,pos.s,view==="cab");for(const o of lirr.trains.values()){if(o.plan.id===train)continue;const q=here(o);if(q)put(o,q.m,q.s,false)}
  for(const k of["single","double","engine"])fleet[k].instanceMatrix.needsUpdate=true;fleet.eyes.geometry.setDrawRange(0,fleet.eyes.n);for(const k of["position","tint"])fleet.eyes.geometry.attributes[k].needsUpdate=true;
  const near=h&&view==="cab"?.4:2;if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix()}cam.position.copy(eye);cam.up.set(0,0,1);cam.lookAt(aim);W.sky.position.copy(eye);
  if(ms-hud>250){hud=ms;if(forced===null&&lirr.night!==night)setNight(lirr.night);drawHud(t,h)}
  if(R.ready)R.render(W.scene,cam);
}
function setNight(n){night=n;W.light(n)}
function size(){const w=innerWidth,h=innerHeight-$(".dash").offsetHeight;canvas.style.height=h+"px";R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?72:58;cam.updateProjectionMatrix()}

/* ---------- controls ---------- */
const canvas=$("canvas"),pts=new Map();let pinch=0;
canvas.addEventListener("pointerdown",e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);touched=Date.now()});
canvas.addEventListener("pointermove",e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;touched=Date.now();
  if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom=clamp(zoom*pinch/d,.35,5);pinch=d;return}
  const k=view==="cab"?.0035:.006;yaw+=dx*k*(view==="cab"?1:-1);pitch=clamp(pitch+dy*k*(view==="cab"?1:-1),view==="cab"?-.6:-1,view==="cab"?.9:.25)});
for(const e of["pointerup","pointercancel"])canvas.addEventListener(e,x=>{pts.delete(x.pointerId);pinch=0;touched=Date.now()});
canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.35,5)},{passive:false});
canvas.addEventListener("keydown",e=>{const k={ArrowLeft:[.08,0],ArrowRight:[-.08,0],ArrowUp:[0,.05],ArrowDown:[0,-.05]}[e.key];if(k){yaw+=k[0];pitch=clamp(pitch+k[1],-.6,.9);touched=Date.now();e.preventDefault()}});
$(".view").onclick=()=>{view=view==="cab"?"out":"cab";yaw=pitch=0;zoom=1;R.warm=0;hud=0;root.classList.toggle("out",view==="out")};
$(".sun").onclick=()=>{forced=!night;setNight(forced);hud=0};
$(".swap").onclick=()=>{const l=choose(train),i=l.find(x=>x.t.plan.id!==train);if(i)board(i.t)};
function close(){open=false;root.classList.remove("show");lirr.pause(false);removeEventListener("resize",size);$("canvas").blur();window.dispatchEvent(new Event("ride3dclose"))}
$(".x").onclick=close;addEventListener("keydown",e=>{if(open&&e.key==="Escape")close()});

window.ride3d={
  covers(t){return !!(W&&t&&here(t))},get state(){return{train,pos:pos&&{s:pos.s,v:pos.v},ready:R?.ready,view,night,target:train&&here(lirr.trains.get(train))?.s,ratio:R?.getPixelRatio(),info:R?.info.render,tiles:W?.stats}},
  async start(id){
    open=true;root.classList.add("show");lirr.pause(true);
    try{
      if(!W){
        const r=await fetch("ride/freeport.json");if(!r.ok)throw new Error("The 3D data answered "+r.status);const data=await r.json();
        W=makeWorld(data,small);W.origin=data.origin.map((v,i)=>i?v:v);W.stops=data.stops;for(const k of["eb","wb"]){const t=W[k];t.near=(x,y)=>W.nearest(t,x,y)}W.x0=Math.min(W.eb.p[0][0],W.eb.p.at(-1)[0]);W.x1=Math.max(W.eb.p[0][0],W.eb.p.at(-1)[0]);
        const c=W.centers.find(c=>c.name==="Rockville Centre");W.home={x:c.x,y:c.y,z:13};
        R=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});R.setPixelRatio(Math.min(small?1.6:2,devicePixelRatio||1));cam=new THREE.PerspectiveCamera(60,1,.3,4000);fleet=makeFleet();new ResizeObserver(()=>{if(open)size()}).observe($(".dash"));
      }
      R.t0=performance.now();addEventListener("resize",size);size();setNight(forced??lirr.night);
      const t=id&&lirr.trains.get(id);board(t&&here(t)?t:choose()[0]?.t);last=performance.now();requestAnimationFrame(frame);canvas.focus({preventScroll:true});
    }catch(e){console.error(e);$(".load").textContent="The 3D ride couldn't load on this device. The map still works."}
  }};
}
