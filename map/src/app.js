"use strict";
{
const $=id=>document.getElementById(id),root=document.documentElement;
const calm=matchMedia("(prefers-reduced-motion: reduce)").matches,phone=()=>innerWidth<=640;
const clock=t=>new Date(t*1000).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"});
const nowS=()=>Date.now()/1000;
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};

/* ---------- day and night follow the sun over Long Island ---------- */
function sunUp(t){
  const d=t/86400+2440587.5-2451545,r=Math.PI/180,g=(357.529+.98560028*d)*r,l=(280.459+.98564736*d+1.915*Math.sin(g)+.02*Math.sin(2*g))*r,e=23.439*r;
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),dec=Math.asin(Math.sin(e)*Math.sin(l)),ha=((280.46061837+360.98564737*d-73.3)*r)-ra;
  return Math.asin(Math.sin(40.8*r)*Math.sin(dec)+Math.cos(40.8*r)*Math.cos(dec)*Math.cos(ha))/r>-3;
}
const forced=location.hash==="#night"?true:location.hash==="#day"?false:null;
const DAY={water:"#a3cfe0",shoal:"#bfe0ea",land:"#f6f8f4",park:"#d5e8ca",r1:"#c3ccc9",r2:"#d3dad7",r4:"#d9e0dd",bld:"#e3e8e5",trunk:"#46524f",case:"#ffffff",stop:"#ffffff",ring:"#24302e",text:"#14201f",halo:"#f6f8f4",sky:"#cfe4ec"};
const NIGHT={water:"#0a1822",shoal:"#143240",land:"#1a272d",park:"#1d332f",r1:"#40525a",r2:"#33434a",r4:"#29383e",bld:"#34454c",trunk:"#a9b7b6",case:"#10191d",stop:"#10191d",ring:"#dfe8e6",text:"#eef3f1",halo:"#16232a",sky:"#14303e"};
let night=null,C=DAY;

/* ---------- map ---------- */
const HOME=phone()?[[-74.01,40.57],[-73.42,40.9]]:[[-74.02,40.57],[-73.05,40.93]];
const dec=a=>{const o=[];let x=0,y=0;for(let i=0;i<a.length;i+=2){x+=a[i];y+=a[i+1];o.push([x/1e5,y/1e5])}return o};
const fc=f=>({type:"geojson",data:{type:"FeatureCollection",features:f}});
const feat=(type,coordinates,properties={})=>({type:"Feature",properties,geometry:{type,coordinates}});
const area=k=>fc([feat("MultiPolygon",BASE[k].map(p=>p.map(dec)))]);
const line=k=>fc([feat("MultiLineString",BASE[k].map(dec))]);
const sources={land:area("land"),water:area("water"),park:area("park"),r1:line("r1"),r2:line("r2"),r3:line("r3"),r4:line("r4"),
  bld:fc(BASE.bld.map(b=>feat("Polygon",[dec(b.slice(1))],{h:b[0]}))),
  rail:fc(RAIL.lines.map(l=>feat("LineString",l[1],{r:l[0]}))),
  stops:fc(Object.entries(RAIL.stops).map(([id,s])=>feat("Point",[s[1],s[2]],{id})))};
const wide=(...z)=>["interpolate",["exponential",1.6],["zoom"],...z];
const routeColor=()=>["match",["get","r"],...Object.entries(RAIL.routes).flatMap(([k,v])=>[k,ink(k)]),C.trunk];
function ink(k){ // lift dark branch colours at night
  const c=RAIL.routes[k]?.[1]||"#4D5357";if(!night)return c;
  const n=parseInt(c.slice(1),16),m=v=>Math.round(v+(255-v)*.28);return"#"+[n>>16,n>>8&255,n&255].map(v=>m(v).toString(16).padStart(2,"0")).join("");
}
const L=(id,type,paint,extra={})=>({id,type,source:id,paint,...extra});
const round={layout:{"line-cap":"round","line-join":"round"}};
const map=new maplibregl.Map({container:"map",antialias:true,pixelRatio:Math.min(2,devicePixelRatio||1),attributionControl:false,maxPitch:70,minZoom:7.5,maxZoom:18,maxBounds:[[-75,40.1],[-71,41.7]],
  bounds:HOME,fitBoundsOptions:{pitch:phone()?30:42,bearing:-8,padding:phone()?20:{left:30,right:30,top:60,bottom:30}},
  style:{version:8,sources,layers:[
    {id:"bg",type:"background",paint:{"background-color":DAY.water}},
    {id:"shoal",type:"line",source:"land",paint:{"line-width":wide(8,7,12,12,16,30),"line-blur":wide(8,6,12,10,16,26)},...round},
    L("land","fill",{"fill-antialias":true}),L("park","fill",{"fill-opacity":["interpolate",["linear"],["zoom"],8.5,.45,11,1]}),L("water","fill",{}),
    L("r4","line",{"line-width":wide(12.5,.5,16,5),"line-opacity":["interpolate",["linear"],["zoom"],12,0,13,1]},{minzoom:12,...round}),
    L("r3","line",{"line-width":wide(12,.6,16,7),"line-opacity":["interpolate",["linear"],["zoom"],11,0,12.5,1]},{minzoom:11,...round}),
    L("r2","line",{"line-width":wide(9,.4,16,9),"line-opacity":["interpolate",["linear"],["zoom"],9,0,10.5,1]},{minzoom:9,...round}),
    L("r1","line",{"line-width":wide(8,.6,16,13)},round),
    {id:"railglow",type:"line",source:"rail",paint:{"line-width":wide(8,9,12,18,16,46),"line-blur":wide(8,7,12,14,16,38)},...round},
    {id:"railcase",type:"line",source:"rail",paint:{"line-width":wide(8,3.6,12,6.4,16,16)},...round},
    L("rail","line",{"line-width":wide(8,2,12,3.4,16,8)},round),
    L("stops","circle",{"circle-pitch-alignment":"map","circle-radius":wide(8,1.4,12,4,16,11),"circle-stroke-width":wide(8,.8,12,1.6,16,3)}),
    L("bld","fill-extrusion",{"fill-extrusion-height":["get","h"],"fill-extrusion-opacity":.86,"fill-extrusion-vertical-gradient":true},{minzoom:11.5})]}});
map.touchZoomRotate.enable();
function theme(){
  const n=forced??!sunUp(nowS());if(n===night)return;night=n;C=n?NIGHT:DAY;root.classList.toggle("night",n);
  const p=(l,k,v)=>map.setPaintProperty(l,k,v);
  p("bg","background-color",C.water);p("shoal","line-color",C.shoal);p("land","fill-color",C.land);p("park","fill-color",C.park);p("water","fill-color",C.water);
  p("r1","line-color",C.r1);p("r2","line-color",C.r2);p("r3","line-color",C.r2);p("r4","line-color",C.r4);
  p("railcase","line-color",C.case);p("stops","circle-color",C.stop);p("stops","circle-stroke-color",C.ring);p("bld","fill-extrusion-color",C.bld);
  map.setLight({anchor:"map",color:"#fff",intensity:n?.25:.18,position:[1.3,200,35]});map.setSky({"sky-color":C.sky,"horizon-color":C.sky,"fog-color":C.water,"fog-ground-blend":.7,"horizon-fog-blend":.6,"sky-horizon-blend":.6});
  paintRail();if(trainLayer.mats){trainLayer.mats.body.color.set(n?"#e4ebea":"#f7f9f8");trainLayer.mats.glass.color.set(n?"#ffdf8c":"#27363c");trainLayer.mats.glass.emissive.set(n?"#8a6a20":"#000")}
}
function paintRail(){
  map.setPaintProperty("rail","line-color",routeColor());map.setPaintProperty("railglow","line-color",routeColor());
  map.setPaintProperty("railglow","line-opacity",branch?["match",["get","r"],branch,night?.5:.28,0]:night?.34:.16);
  map.setPaintProperty("rail","line-opacity",branch?["match",["get","r"],branch,1,"0",.55,.18]:1);
}

/* ---------- trains ---------- */
const trains=new Map();let carsBy=new Map(),carsTime=0,crowd=false;let feed=null,station=null,back=null,alerts=[],alertsOK=null;let feedTime=0,feedOK=null,branch=null,sel=null;
const a={x:0,y:0},b={x:0,y:0};
const tone={};const shown=t=>!branch||t.plan.route===branch||t===sel;
const MAXI=2400;const UNKNOWN=8; // cars drawn when the count is not reported
const HISTORY=480; // seconds of real travel shown behind each train
const black=new THREE.Color("#000"),white=new THREE.Color("#fff"),beam=new THREE.Color("#ffe9ae");
// where a train was at an earlier moment, from the times it reached the stations behind it
function wasAt(plan,t){
  if(t>=plan.w[0][0])return distAt(plan,t);
  const h=plan.past??=(()=>{
    const[t0,d0]=plan.w[0],o=[];
    for(const s of plan.S){if(s.d>d0+1)break;for(const x of[s.arr||s.dep,s.dep||s.arr])if(x>0&&x<=t0&&(!o.length||x>=o[o.length-1][0]))o.push([x,s.d])}
    o.push([t0,d0]);return o})();
  if(t<=h[0][0])return h[0][1];
  for(let i=1;i<h.length;i++)if(t<h[i][0])return h[i-1][1]+(h[i][1]-h[i-1][1])*(t-h[i-1][0])/(h[i][0]-h[i-1][0]);
  return h[h.length-1][1];
}
// flat strips that follow the track: a shadow under each train, the trail behind it and its headlight
const ribbons={
  max:24000,n:0,q:{x:0,y:0},
  init(){
    const g=this.geo=new THREE.BufferGeometry(),A=(k,n)=>{const x=new THREE.BufferAttribute(new Float32Array(this.max*n),n);x.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,x);return x.array};
    this.P=A("position",3);this.U=A("uvw",4);this.T=A("tint",4);
    this.mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{night:{value:0}},
      vertexShader:"attribute vec4 uvw;attribute vec4 tint;varying vec4 q;varying vec4 c;void main(){q=uvw;c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:`precision highp float;varying vec4 q;varying vec4 c;uniform float night;
void main(){ // q: along 0 to 1, across -1 to 1, kind, running light (0 to 1 per wave, below 0 when stopped)
  float e=1.-abs(q.y),a;vec3 k=c.rgb;
  if(q.z<.5)a=smoothstep(0.,.75,e)*smoothstep(0.,.08,q.x)*smoothstep(0.,.08,1.-q.x);
  else if(q.z<1.5){float f=1.-q.x;a=smoothstep(0.,.45,e)*(.12+.88*f)*smoothstep(0.,.25,f);
    if(q.w>=0.){float w=fract(q.w),p=smoothstep(.45,.95,w)*(1.-smoothstep(.95,1.,w));k=mix(k,vec3(1.),p*.85*night);a=mix(a*(.38+.24*night),min(1.,a*1.6+.12*f),p);}}
  else a=smoothstep(0.,1.,e)*pow(1.-q.x,1.6);
  gl_FragColor=vec4(k*c.a*a,c.a*a);}`,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
  },
  start(cx,cy){this.n=0;this.cx=cx;this.cy=cy},
  add(sh,d0,d1,off,width,kind,color,alpha,phase,mpp){
    d0=Math.max(0,Math.min(sh.len,d0));d1=Math.max(0,Math.min(sh.len,d1));
    const px=Math.abs(d1-d0)/mpp,N=Math.max(3,Math.min(32,Math.ceil(px/4))),way=d1>d0?1:-1,h=Math.max(width*.6,3),q=this.q;let was=null;
    if(this.n+N*6>this.max||px<.5)return;
    const put=(p,v)=>{const i=this.n++,u=p[4];this.P[i*3]=p[v<0?0:2];this.P[i*3+1]=p[v<0?1:3];this.P[i*3+2]=0;
      this.U[i*4]=u;this.U[i*4+1]=v;this.U[i*4+2]=kind;this.U[i*4+3]=phase<0?-1:phase+p[5];this.T[i*4]=color.r;this.T[i*4+1]=color.g;this.T[i*4+2]=color.b;this.T[i*4+3]=alpha};
    for(let i=0;i<=N;i++){
      const u=i/N,d=d0+(d1-d0)*u;pointAt(sh,d-h,q);const x0=q.x,y0=q.y;pointAt(sh,d+h,q);
      const dx=q.x-x0,dy=q.y-y0,m=Math.hypot(dx,dy)||1,nx=dy/m,ny=-dx/m;pointAt(sh,d,q); // nx, ny: right-hand side of travel
      const l=off-width,r=off+width,now=[q.x+nx*l-this.cx,mercY(q.y+ny*l,this.cy),q.x+nx*r-this.cx,mercY(q.y+ny*r,this.cy),u,way<0?64-px*u/30:0];
      if(was){put(was,-1);put(was,1);put(now,-1);put(was,1);put(now,1);put(now,-1)}was=now;
    }
  },
  end(){for(const k of["position","uvw","tint"])this.geo.attributes[k].needsUpdate=true;this.geo.setDrawRange(0,this.n)}
};
ribbons.init();

const trainLayer={id:"trains",type:"custom",renderingMode:"3d",
  onAdd(m,gl){
    this.cam=new THREE.Camera();this.scene=new THREE.Scene();
    this.scene.add(new THREE.AmbientLight(0xffffff,.72));const s=new THREE.DirectionalLight(0xffffff,.42);s.position.set(-.5,-.7,1);this.scene.add(s);
    // one car: 1 long (x), 1 wide (y), 1 high (z)
    const box=(l,w,z0,z1)=>{const g=new THREE.BoxGeometry(l,w,z1-z0);g.translate(0,0,(z0+z1)/2);return g};
    this.mats={body:new THREE.MeshLambertMaterial({color:"#f7f9f8"}),glass:new THREE.MeshLambertMaterial({color:"#27363c"}),roof:new THREE.MeshLambertMaterial({color:"#ffffff"}),edge:new THREE.MeshBasicMaterial({color:"#ffffff"})};
    const add=(g,m)=>{const i=new THREE.InstancedMesh(g,m,MAXI);i.frustumCulled=false;i.count=0;this.scene.add(i);return i};
    const soft=(l,w,z0,z1)=>{ // the same block with rounded corners
      const x=l/2,y=w/2,rx=.09,ry=.24,s=new THREE.Shape();s.moveTo(-x+rx,-y);s.lineTo(x-rx,-y);s.quadraticCurveTo(x,-y,x,-y+ry);s.lineTo(x,y-ry);s.quadraticCurveTo(x,y,x-rx,y);
      s.lineTo(-x+rx,y);s.quadraticCurveTo(-x,y,-x,y-ry);s.lineTo(-x,-y+ry);s.quadraticCurveTo(-x,-y,-x+rx,-y);
      const g=new THREE.ExtrudeGeometry(s,{depth:z1-z0,bevelEnabled:false,curveSegments:4});g.translate(0,0,z0);return g};
    this.parts=[add(soft(.95,1,.08,.5),this.mats.roof),add(soft(.951,1.01,.5,.78),this.mats.glass),add(soft(.95,1,.78,.88),this.mats.body),add(soft(.93,.86,.88,1),this.mats.roof)];
    this.double=[add(soft(.95,1,.08,.42),this.mats.roof),add(soft(.951,1.01,.42,.68),this.mats.glass),add(soft(.95,1,.68,.9),this.mats.body),add(soft(.951,1.01,.9,1.16),this.mats.glass),add(soft(.95,1,1.16,1.26),this.mats.body),add(soft(.93,.86,1.26,1.4),this.mats.roof)];
    for(const p of[this.double[0],this.double[5]])p.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(MAXI*3),3);
    for(const i of[0,3])this.parts[i].instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(MAXI*3),3);
    this.flat=new THREE.Mesh(ribbons.geo,ribbons.mat);this.flat.frustumCulled=false;this.flat.renderOrder=-1;this.scene.add(this.flat);
    this.r=new THREE.WebGLRenderer({canvas:m.getCanvas(),context:gl,antialias:true});this.r.autoClear=false;
  },
  render(gl,mat){
    const c=map.getCenter(),mc=maplibregl.MercatorCoordinate.fromLngLat(c),k=mc.meterInMercatorCoordinateUnits();
    const cx=(c.lng+73)*KX,cy=(c.lat-40.7)*KY,kx=1/360/KX,ky=k; // local metres -> mercator
    const M=new THREE.Matrix4(),pos=new THREE.Matrix4(),col=new THREE.Color(),top=new THREE.Color(),dark=new THREE.Color("#39464a");let n=0,n2=0;
    const{w:W,l:LEN,mpp}=size();ribbons.start(cx,cy);
    for(const t of trains.values()){
      if(!shown(t))continue;
      const big=t===sel?1.25:1,w=W*(W>5?big:1),l=LEN*(W>5?big:1);col.set(tone[t.plan.route+night]??=ink(t.plan.route));
      const cars=carsOf(t.plan),CARS=cars?cars.length:UNKNOWN,dbl=isDouble(t.plan,cars),heat=crowd||t===sel;
      const total=l*CARS,sh=t.plan.shape,front=Math.min(sh.len,t.d+total/2),lo=Math.max(0,Math.min(front-total,sh.len-total));
      const rear=lo,off=w*.62,moving=t.v>.5,far=map.getZoom()<11.5;
      ribbons.add(sh,rear-w*.35,rear+total+w*.35,off+w*.12,w*(far?1.05:.95),0,black,night?.5:.3,0,mpp);
      const from=Math.max(t.tail??rear,rear-130*mpp);
      if(rear-from>2*mpp)ribbons.add(sh,rear+l*.4,from,off,w*.56,1,col,night?.95:.8,moving&&!calm?t.phase:-1,mpp);
      if(night&&moving)ribbons.add(sh,rear+total-w*.2,Math.min(sh.len,rear+total+Math.max(w*3.2,60)),off,w*1.1,2,beam,.75,0,mpp);
      const grow=far?1.06:1;
      for(let i=0;i<CARS&&n<MAXI&&n2<MAXI;i++){
        const car=cars?.[CARS-1-i],eng=car?.engine,two=dbl&&!eng;
        pointAt(sh,lo+l*i,a);pointAt(sh,lo+l*(i+1),b);
        const dx=b.x-a.x,dy=b.y-a.y,h=Math.hypot(dx,dy)||1,ux=dx/h,uy=dy/h;
        const x=(a.x+b.x)/2+uy*off-cx,y=mercY((a.y+b.y)/2-ux*off,cy);
        pos.set(ux*l*grow,-uy*w,0,x, uy*l*grow,ux*w,0,y, 0,0,w*1.15,0, 0,0,0,1);
        const set=two?this.double:this.parts,k=two?n2++:n++;for(const p of set)p.setMatrixAt(k,pos);
        if(heat&&!eng&&(car?.level||crowd))top.set(LEVEL_COLOR[car?.level||0]);else top.copy(eng?dark:col).lerp(white,eng?0:night?.1:.16);
        set[0].setColorAt(k,crowd&&!eng?top:col);set[set.length-1].setColorAt(k,top);
      }
    }
    ribbons.end();
    for(const p of[...this.parts,...this.double]){p.count=this.parts.includes(p)?n:n2;p.instanceMatrix.needsUpdate=true;if(p.instanceColor)p.instanceColor.needsUpdate=true}
    M.fromArray(mat);M.multiply(new THREE.Matrix4().set(kx,0,0,mc.x, 0,-ky,0,mc.y, 0,0,k,0, 0,0,0,1));
    this.cam.projectionMatrix=M;this.r.resetState();if(n+n2){ribbons.mat.uniforms.night.value=night?1:0;this.r.clearDepth();this.r.render(this.scene,this.cam)}this.r.resetState();
  }};
// north offset in local metres, corrected so far-away trains still sit exactly on the mercator track
function mercY(y,cy){
  const lat=40.7+y/KY,lc=40.7+cy/KY,f=v=>Math.log(Math.tan(Math.PI/4+v*Math.PI/360));
  return(f(lat)-f(lc))*6378137*Math.cos(lc*Math.PI/180);
}
function size(){ // real size up close, large enough to see and tap when zoomed out
  const z=map.getZoom(),mpp=40075016*.757/512/2**z,px=Math.max(5.5,Math.min(9,5.5+(z-9)*.7)),w=Math.max(4,px*mpp),l=Math.max(26,Math.max(2.3,Math.min(16,2.5+(z-9)*2.1))*mpp);
  return{w,l,mpp};
}
const ll=(t,o=0)=>{pointAt(t.plan.shape,t.d+o,a);return[a.x/KX-73,a.y/KY+40.7]};

/* ---------- labels ---------- */
const cv=$("labels"),g=cv.getContext("2d");
const labelBoxes=[];const rank={"237":9,"349":8,"102":9,"241":8,"92":7,"27":7,"179":7,"141":7,"164":7,"91":6,"113":7,"171":7,"73":6,"154":6,"65":5,"84":5,"163":5,"183":6,"132":5,"211":4,"214":4,"191":4};
const names=Object.entries(RAIL.stops).map(([id,s])=>({id,n:s[0],p:[s[1],s[2]],r:rank[id]||0})).sort((x,y)=>y.r-x.r);
function drawLabels(){
  const dpr=Math.min(2,devicePixelRatio||1),w=innerWidth,h=innerHeight;
  if(cv.width!==w*dpr||cv.height!==h*dpr){cv.width=w*dpr;cv.height=h*dpr}
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.textBaseline="middle";g.lineJoin="round";
  const z=map.getZoom(),used=[],bd=map.getBounds();
  labelBoxes.length=0;for(const id of["stationBtn","branchBtn","alertBtn","crowdBtn","cabBtn","legend","home","branches","stations","alerts","sheet","board"]){const r=$(id).getBoundingClientRect();if(r.width)used.push([r.left-4,r.top-4,r.right+4,r.bottom+4])}
  used.push([0,0,300,72]);
  const hit=q=>used.some(u=>q[0]<u[2]&&q[2]>u[0]&&q[1]<u[3]&&q[3]>u[1]);
  for(const t of trains.values()){ // trains the LIRR counts as late: 6 minutes or more
    if(!shown(t)||t===sel)continue;const m=lateBy(t);if(m<6)continue;
    const p=map.project(ll(t));if(p.x<0||p.x>w||p.y<20||p.y>h)continue;
    const txt=m+" min late";g.font="600 13px Archivo,Arial,sans-serif";const tw=g.measureText(txt).width+12,x=p.x-tw/2,y=p.y-32,q=[x-2,y-2,x+tw+2,y+22];if(hit(q))continue;used.push(q);
    g.fillStyle="#b3261e";g.beginPath();g.roundRect(x,y,tw,20,6);g.fill();g.fillStyle="#fff";g.fillText(txt,x+6,y+10.5);
  }
  if(sel&&!sel.future){const p=map.project(ll(sel)),s=sel.plan.S,txt="to "+RAIL.stops[s[s.length-1].id][0];
    g.font="600 15px Archivo,Arial,sans-serif";const tw=g.measureText(txt).width+20,x=p.x-tw/2,y=p.y-54;
    g.fillStyle=ink(sel.plan.route);g.beginPath();g.roundRect(x,y,tw,28,8);g.moveTo(p.x-6,y+28);g.lineTo(p.x,y+35);g.lineTo(p.x+6,y+28);g.fill();
    g.fillStyle=dark(ink(sel.plan.route))?"#fff":"#121212";g.fillText(txt,x+10,y+14.5);used.push([x-4,y-4,x+tw+4,y+36])}
  for(const s of names){
    if(s.id===station){}else if(z<8.8&&s.r<7||z<10&&s.r<5||z<11&&s.r<4&&z<10.7)continue;
    if(!bd.contains(s.p))continue;
    const p=map.project(s.p);if(p.x<-40||p.x>w+40||p.y<0||p.y>h)continue;
    const size=s.r>=7?15:13.5;g.font=(s.r>=5?"600 ":"500 ")+size+"px Archivo,Arial,sans-serif";
    const tw=g.measureText(s.n).width,dy=z>13?20:13,q=[p.x-tw/2-3,p.y+dy-9,p.x+tw/2+3,p.y+dy+9];if(hit(q)&&s.id!==station)continue;used.push(q);labelBoxes.push([q,s.id]);
    g.lineWidth=4;g.strokeStyle=C.halo;g.strokeText(s.n,p.x-tw/2,p.y+dy);g.fillStyle=C.text;g.fillText(s.n,p.x-tw/2,p.y+dy);
  }
}
const dark=c=>{const n=parseInt(c.slice(1),16);return(n>>16)*.299+(n>>8&255)*.587+(n&255)*.114<150};

/* ---------- live feed ---------- */
let carsTried=0;
async function pollCars(){
  carsTried=nowS();
  try{carsBy=await fetchCars();carsTime=nowS()}catch(e){console.error(e);if(nowS()-carsTime>180)carsBy=new Map()}
}
const carsOf=p=>p&&carsBy.get((p.date||dayOf(nowS()))+"_"+p.num)||null;
const isDouble=(p,c)=>c?c.some(x=>x.double):/^(4\d\d|5\d\d|50[0-2]\d)$/.test(p.lead||"");
async function poll(){
  try{
    const[f]=await Promise.all([fetchFeed(),RELAY||nowS()-carsTried>55?pollCars():null]),now=nowS(),live=new Set();feedTime=f.time;feed=f;feedOK=true;
    for(const t of f.trips){
      const plan=planTrain(t,now);if(!plan)continue;live.add(t.id);
      const old=trains.get(t.id);if(old){old.plan=plan;old.miss=0}else trains.set(t.id,{plan,d:distAt(plan,now)});
    }
    for(const[id,t]of trains)if(!live.has(id)){trains.delete(id);if(t===sel)gone(t)}
    if(sel?.future)refreshFuture();
  }catch(e){console.error(e);feedOK=false}
  status();drawBranches();drawAlerts();if(sel)drawSheet();if(station)drawBoard();dirty=true;
}
function gone(t){ // the ridden train has finished its run
  sel=null;ride=false;const s=t.plan.S;$("next").textContent="This train has reached "+RAIL.stops[s[s.length-1].id][0];$("late").textContent="";$("ride").hidden=true;$("fix").textContent="";
}
function status(){
  const age=Math.round(nowS()-feedTime),n=[...trains.values()].filter(shown).length;
  $("status").textContent=intro>0?"Replaying the last 8 minutes":feedOK===null?"Finding trains":feedOK||age<90&&feedTime?
    `${n} ${n===1?"train":"trains"}, updated ${age<60?Math.max(0,age)+" sec":Math.round(age/60)+" min"} ago`:
    feedTime?`Can't reach the MTA. Last update ${clock(feedTime)}`:"Can't reach the MTA. Trying again";
}

/* ---------- branches ---------- */
function drawBranches(){
  const n={};for(const t of trains.values())n[t.plan.route]=(n[t.plan.route]||0)+1;
  const rows=Object.entries(RAIL.routes).filter(([k])=>k<=10||n[k]).sort((x,y)=>x[1][0].localeCompare(y[1][0]));
  const box=$("branches"),key=document.activeElement?.dataset?.r;box.replaceChildren(...[["",["All branches","" ]],...rows].map(([k,r])=>{
    const e=document.createElement("button"),i=document.createElement("i"),c=document.createElement("b");e.dataset.r=k;
    e.setAttribute("aria-pressed",String((branch||"")===k));i.style.background=k?ink(k):C.trunk;c.textContent=k?n[k]||0:trains.size;
    e.append(i,r[0].replace(" Branch",""),c);e.onclick=()=>pickBranch(k||null);return e}));
  if(key!==undefined)box.querySelector(`[data-r="${key}"]`)?.focus();
}
function pickBranch(k){
  branch=k;$("branchBtn").textContent=k?RAIL.routes[k][0]:"All branches";if(sel&&k&&sel.plan.route!==k)deselect();
  if(phone())pop(null);paintRail();drawBranches();status();
  if(k){const bb=new maplibregl.LngLatBounds();for(const s of SHAPES)if([...trains.values()].some(t=>t.plan.route===k&&t.plan.shape===s))for(let i=0;i<s.n;i+=8)bb.extend([s.x[i]/KX-73,s.y[i]/KY+40.7]);
    for(const l of RAIL.lines)if(l[0]===k)for(const p of l[1])bb.extend(p);if(!bb.isEmpty())fit(bb)}else island();
}
const fit=bb=>{const c=map.cameraForBounds(bb,{bearing:-8,padding:phone()?{top:130,bottom:60,left:20,right:20}:{top:60,bottom:40,left:270,right:40}});
  map.easeTo({center:c.center,zoom:Math.min(12.5,c.zoom+.15),bearing:-8,pitch:phone()?30:42,padding:{top:0,bottom:0,left:0,right:0},duration:calm?0:1400})};
const island=()=>fit(HOME);
const POPS={stations:"stationBtn",branches:"branchBtn",alerts:"alertBtn"};
const popOpen=()=>Object.keys(POPS).some(k=>!$(k).hidden);
function pop(k){
  for(const p in POPS){const o=p===k&&$(p).hidden;$(p).hidden=!o;$(POPS[p]).setAttribute("aria-expanded",String(o))}
  if(k&&phone()&&!$(k).hidden&&(sel||station))deselect();dirty=true;
}
for(const p in POPS)$(POPS[p]).onclick=()=>{pop(p);if(p==="stations"&&!$(p).hidden){$("find").value="";drawFound();$("find").focus()}if(p==="alerts")drawAlerts()};
$("home").onclick=()=>{ride=false;rideBtn();branch?pickBranch(null):island()};

/* ---------- selected train ---------- */
let ride=false,cam=null,hold=false,holdUntil=0;
function select(t,from=null){
  sel=t;sheetKey="";$("board").hidden=true;station=null;back=from;$("back").hidden=!from;if(from)$("back").textContent="\u2039 "+RAIL.stops[from][0];if(phone())pop(null);
  $("sheet").hidden=false;$("ride").hidden=!!t.future;document.body.classList.add("open");$("home").hidden=false;
  const s=t.plan.S,c=ink(t.plan.route),r=RAIL.routes[t.plan.route]?.[0]||"LIRR";
  $("sheet").style.setProperty("--c",c);$("sheet").style.setProperty("--ct",dark(c)?"#fff":"#121212");
  $("dest").textContent=RAIL.stops[s[s.length-1].id][0];$("sub").textContent=`${r}, train ${t.plan.num}`;
  drawSheet();$("sheet").scrollTop=0;if(t.future){ride=false;rideBtn();dirty=true}else startRide();
}
function deselect(){sel=null;station=null;back=null;ride=false;$("board").hidden=true;$("sheet").hidden=true;document.body.classList.remove("open");dirty=true}
$("close").onclick=deselect;
const lateBy=t=>{const S=t.plan.S,i=t.plan.waiting?0:nextStop(t),s=S[i<0?S.length-1:i];return s.delay==null?0:Math.round(s.delay/60)};
const nextStop=t=>t.plan.S.findIndex(s=>s.d>t.d+25);
let sheetKey="",carsKey="";
const keys=l=>{const d=el("div","keys");for(const k of l){const s=el("span"),i=el("i");i.style.background=LEVEL_COLOR[k];s.append(i,LEVEL_NAME[k]);d.append(s)}return d};
function drawCars(p){ // the train from front to rear, one box per car
  const box=$("cars"),cars=carsOf(p),d=describeCars(cars),key=p.id+JSON.stringify(cars)+isDouble(p,cars);if(key===carsKey)return;carsKey=key;box.hidden=false;
  if(!cars){box.replaceChildren(el("p","",(isDouble(p,null)?"Double-decker train. ":"")+"Number of cars not reported"+(p.fix?"":" yet")));return}
  const title=`${d.n} ${d.double?"double-decker ":""}${d.n===1?"car":"cars"}`+(cars.some(c=>c.engine)?" and an engine":""),row=el("div","train"),ends=el("div","ends"),said=[];let k=0;
  for(const c of cars){
    const b=el("div","car"+(c.engine?" engine":c.double?" double":"")+(c.level?"":" none"));
    if(!c.engine){k++;b.append(el("b","",k));b.style.setProperty("--k",LEVEL_COLOR[c.level]);if(c.level===5)b.style.color="#fff";
      const t=`Car ${k}: ${LEVEL_NAME[c.level].toLowerCase()}`+(c.pax!==null&&c.level?`, about ${c.pax} riders`:"");b.title=t;said.push(t)}
    else b.title="Engine";
    row.append(b);
  }
  row.setAttribute("role","img");row.setAttribute("aria-label",`From the front. ${said.join(". ")}`);ends.append(el("span","","Front"),el("span","","Rear"));
  const lv=[...new Set(cars.filter(c=>!c.engine).map(c=>c.level))].sort();
  box.replaceChildren(el("p","",title+(d.room?`. ${d.room}`:"")),row,ends,d.known?keys(lv):el("div","none","Crowding isn't measured on this train."));
}
function setCrowd(o){crowd=o;$("crowdBtn").setAttribute("aria-pressed",String(o));$("legend").hidden=!o;if(o&&!$("legend").firstChild)$("legend").append(keys([1,2,3,4,5,0]));dirty=true}
$("crowdBtn").onclick=()=>{pop(null);setCrowd(!crowd)};
function drawSheet(){
  const t=sel;if(!t)return;const p=t.plan,S=p.S,now=nowS(),name=s=>RAIL.stops[s.id][0];
  let i=nextStop(t);const stopped=S.findIndex(s=>Math.abs(s.d-t.d)<=25);
  const eta=s=>{const m=Math.round(((s.arr||s.dep)-now)/60);return m<1?"arriving now":m+" min"};
  $("next").textContent=t.canceled?"This train is canceled":t.future?`Leaves ${name(S[0])} in ${mins(S[0].dep-now)}`:p.waiting?`Waiting to leave ${name(S[0])}`:i<0?`Arrived at ${name(S[S.length-1])}`:stopped>=0?`At ${name(S[stopped])}, then ${name(S[i])}`:`Next stop ${name(S[i])}, ${eta(S[i])}`;
  const ref=S[p.waiting?0:i<0?S.length-1:i],late=ref.delay==null?null:Math.round(ref.delay/60);
  $("late").textContent=t.canceled?"":late==null?(t.future?"Scheduled":"No timing reported"):p.waiting&&S[0].dep?`Leaves ${clock(S[0].dep)}`+(late>=2?`, ${late} min late`:""):late>=2?`Running ${late} min late`:late<=-2?`${-late} min early`:"On time";
  $("late").classList.toggle("bad",late>=6);
  drawCars(p);
  const at=p.waiting?0:stopped>=0?stopped:i,key=p.id+at+S.map(s=>s.arr+s.dep).join();
  if(key!==sheetKey){const fresh=!sheetKey.startsWith(p.id+at);sheetKey=key;const ol=$("stops"),top=ol.scrollTop;
    ol.replaceChildren(...S.map((s,j)=>{const li=document.createElement("li"),m=document.createElement("time");li.className=j===at?"at":s.d<t.d?"past":"";m.textContent=s.arr||s.dep?clock(s.arr||s.dep):"";li.append(name(s)+(s.track&&j>=at?`, track ${s.track}`:""),m);return li}));
    ol.scrollTop=top;if(fresh&&at>0){const li=ol.children[at];ol.scrollTop=li.offsetTop-ol.offsetTop-40}}
  const age=p.fix?Math.round(now-p.fix):0;
  $("fix").textContent=t.future?"It appears on the map once it's ready to leave.":!p.fix?"No position reported, so this follows predicted times":age<90?`Position reported ${Math.max(0,age)} sec ago`:`Last reported ${Math.round(age/60)} min ago, so its position is an estimate`;
}
function rideBtn(){$("ride").textContent=ride?"Riding along":"Ride along";$("ride").setAttribute("aria-pressed",String(ride))}
$("ride").onclick=()=>{ride?(ride=false,rideBtn()):startRide()};
function heading(t){
  pointAt(t.plan.shape,t.d-150,a);pointAt(t.plan.shape,t.d+250,b);return Math.atan2(b.x-a.x,b.y-a.y)*180/Math.PI;
}
const turn=(x,y)=>((y-x+540)%360+360)%360-180;
function startRide(){
  ride=true;rideBtn();const c=map.getCenter();map.stop();
  cam={t0:performance.now(),ms:calm?1:2200,c:[c.lng,c.lat],z:map.getZoom(),p:map.getPitch(),b:map.getBearing(),tz:Math.max(map.getZoom(),15.2),tp:62,own:false};
}
function resume(){ // keep whatever zoom, tilt and angle the rider chose
  const c=map.getCenter();cam={t0:performance.now(),ms:500,c:[c.lng,c.lat],z:map.getZoom(),p:map.getPitch(),b:map.getBearing(),tz:map.getZoom(),tp:map.getPitch(),own:cam.own||Math.abs(turn(map.getBearing(),cam.last??map.getBearing()))>4};
  if(cam.own)cam.tb=map.getBearing();
}
function rideCam(now){
  if(hold||now<holdUntil){cam.wait=true;return}
  if(cam.wait)resume();
  let u=Math.min(1,(now-cam.t0)/cam.ms);u=u*u*(3-2*u);
  const[x,y]=ll(sel),h=cam.own?cam.tb:heading(sel),mix=(p,q)=>p+(q-p)*u;
  if(u===1)cam.b+=turn(cam.b,h)*(calm?1:.03);
  const bear=u<1?cam.b+turn(cam.b,h)*u:cam.b;if(u<1&&u>.999)cam.b=bear;
  if(u<1)cam.lastU=bear;else if(cam.lastU!==undefined){cam.b=cam.lastU;cam.lastU=undefined}
  cam.last=u<1?bear:cam.b;
  // reach the train early, while still zoomed out, then close in
  const v=1-(1-u)**3;
  map.jumpTo({center:[cam.c[0]+(x-cam.c[0])*(cam.ms>1000?v:u),cam.c[1]+(y-cam.c[1])*(cam.ms>1000?v:u)],zoom:mix(cam.z,cam.tz),pitch:mix(cam.p,cam.tp),bearing:cam.last,padding:phone()?{top:60,bottom:innerHeight*.42,left:0,right:0}:{top:0,bottom:0,left:0,right:innerWidth>900?340:0}});
}
const canvas=map.getCanvasContainer(),fingers=new Map();
canvas.addEventListener("pointerdown",e=>{fingers.set(e.pointerId,[e.clientX,e.clientY]);hold=true},true);
addEventListener("pointermove",e=>{const s=fingers.get(e.pointerId);if(s&&ride&&fingers.size===1&&e.button!==2&&!(e.buttons&2)&&!e.ctrlKey&&Math.hypot(e.clientX-s[0],e.clientY-s[1])>8){ride=false;rideBtn()}},true);
for(const n of["pointerup","pointercancel"])addEventListener(n,e=>{fingers.delete(e.pointerId);if(!fingers.size)hold=false},true);
canvas.addEventListener("wheel",()=>{holdUntil=performance.now()+350},{capture:true,passive:true});
map.getCanvas().addEventListener("keydown",()=>{if(ride){ride=false;rideBtn()}});
addEventListener("keydown",e=>{if(e.key==="Escape"){if(popOpen())pop(null);else deselect()}});

function nearest(p,r){
  let best=null,bd=r;const sz=size();
  for(const t of trains.values())if(shown(t))for(const k of[-.4,-.2,0,.2,.4]){const q=map.project(ll(t,k*sz.l*(carsOf(t.plan)?.length||UNKNOWN))),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;best=t}}
  return best;
}
map.on("click",e=>{
  const p=e.point,lb=labelBoxes.find(([q])=>p.x>=q[0]&&p.x<=q[2]&&p.y>=q[1]&&p.y<=q[3]);if(lb)return openStation(lb[1]);
  const t=nearest(p,phone()?26:18);if(t)return select(t);
  const s=nearStop(p,phone()?26:16);if(s)return openStation(s);
  if(phone())pop(null);
});
function nearStop(p,r){
  let best=null,bd=r;const bb=map.getBounds();
  for(const s of names){if(!bb.contains(s.p))continue;const q=map.project(s.p),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;best=s.id}}
  return best;
}
map.on("mousemove",e=>{map.getCanvas().style.cursor=nearest(e.point,16)||nearStop(e.point,14)||labelBoxes.some(([q])=>e.point.x>=q[0]&&e.point.x<=q[2]&&e.point.y>=q[1]&&e.point.y<=q[3])?"pointer":""});
map.on("move",()=>{dirty=true;$("home").hidden=!sel&&!station&&map.getZoom()<11.5&&!branch});

/* ---------- stations ---------- */
const mins=s=>{const m=Math.max(0,Math.round(s/60));return m<1?"under a minute":m<60?m+" min":`${Math.floor(m/60)} hr ${m%60} min`};
let more={},boardKey="";
function openStation(id){
  pop(null);sel=null;ride=false;back=null;station=id;more={};boardKey="";$("sheet").hidden=true;$("board").hidden=false;$("home").hidden=false;document.body.classList.add("open");
  $("stName").textContent=RAIL.stops[id][0];drawBoard();$("stBody").scrollTop=0;
  try{localStorage.lirrStation=id}catch{}
  map.easeTo({center:RAIL.stops[id].slice(1),zoom:Math.max(map.getZoom(),13.6),pitch:55,padding:phone()?{top:60,bottom:innerHeight*.55,left:0,right:0}:{top:0,bottom:0,left:0,right:innerWidth>900?340:0},duration:calm?0:1600});
}
$("stClose").onclick=deselect;$("back").onclick=()=>openStation(back);
const isWaiting=id=>!!trains.get(id)?.plan.waiting;
function depRow(d,now){
  const b=el("button","row"+(d.canceled?" off":"")),i=el("i"),m=el("span"),r=el("span","r");b.dataset.k=d.id+d.date;i.style.background=ink(d.route);
  const S=d.S||schedStops(d.sched),late=d.delay==null?0:Math.round(d.delay/60),big=["237","349","241"].includes(station);
  const tr=d.track?"Track "+d.track:big&&d.live?"Track not posted":"";
  const st=d.canceled?"Canceled":d.held?"Due out now":late>=2?`${late} min late`:!d.live?"Scheduled":d.delay==null?"":"On time";
  const sm=el("small");if(tr)sm.append(tr+(st?", ":""));if(st)sm.append(el("span",d.canceled||late>=6?"bad":"",tr?st.replace(/^[A-Z]/,c=>c.toLowerCase()):st));
  m.append(el("strong","",RAIL.stops[S[S.length-1].id][0]),sm);
  const info=d.canceled?null:describeCars(carsOf({date:d.date,num:d.id.split("_")[2]}));
  if(info)m.append(el("small","",`${info.n} ${info.double?"double-decker ":""}${info.n===1?"car":"cars"}`+(info.room?`. ${info.room}`:"")));
  const w=Math.round((d.time-now)/60);r.append(el("strong","",w<1?"Now":w<60?w+" min":clock(d.time)),el("small","",w<60?clock(d.time):""));
  b.append(i,m,r);b.onclick=()=>openDeparture(d);return b;
}
function drawBoard(){
  const now=nowS(),box=$("stBody"),al=alertsFor(alerts,station,now);
  if(!feed){if(boardKey!=="wait"){boardKey="wait";box.replaceChildren(el("p","none",feedOK===false?"Can't reach the MTA for departures. Trying again.":"Loading departures"))}return}
  const all=departures(station,feed,now,isWaiting),stale=now-feedTime>180;
  const key=JSON.stringify([all.map(d=>[d.id,d.time,d.delay,d.track,d.canceled,d.held,Math.round((d.time-now)/60),describeCars(carsOf({date:d.date,num:d.id.split("_")[2]}))]),al.map(a=>a.id),more,stale,night]);if(key===boardKey)return;boardKey=key;
  const f=document.activeElement?.dataset?.k,top=box.scrollTop,out=[];
  if(stale)out.push(el("p","none",`Can't reach the MTA. Times are from ${clock(feedTime)}.`));
  for(const a of al)out.push(alertCard(a,now));
  for(const[dir,title]of[[1,"Westbound"],[0,"Eastbound"]]){
    const l=all.filter(d=>d.dir===dir);if(!l.length)continue;const n=more[dir]||4;out.push(el("h3","",title),...l.slice(0,n).map(d=>depRow(d,now)));
    if(l.length>n){const b=el("button","more","Show later trains");b.dataset.k="more"+dir;b.onclick=()=>{more[dir]=n+8;drawBoard()};out.push(b)}
  }
  if(!all.length)out.push(el("p","none","No departures in the next 6 hours."));
  if(!timetableFits(feed)||!TIMES.days.some(l=>l.includes(dayOf(now))))out.push(el("p","none","Later trains are missing because this map's timetable is out of date."));
  box.replaceChildren(...out);box.scrollTop=top;if(f)box.querySelector(`[data-k="${CSS.escape(f)}"]`)?.focus();
}
function openDeparture(d){
  const t=trains.get(d.id),from=station;if(t&&!d.canceled)return select(t,from);
  select({future:true,canceled:d.canceled,date:d.date,id:d.id,d:-1,plan:futurePlan(d)},from);
}
function futurePlan(d){const S=(d.S||schedStops(d.sched)).map((s,i)=>({...s,d:i}));return{id:d.id,date:d.date,num:d.id.split("_")[2]||d.id,route:d.route,S,waiting:true,fix:0,w:[]}}
function refreshFuture(){ // a train opened before it left: follow it once it is on the map
  const live=trains.get(sel.id);if(live&&!sel.canceled){const b=back;select(live,b);ride=false;rideBtn();return}
  const t=feed.trips.find(t=>t.id===sel.id&&(!t.date||t.date===sel.date));
  if(t){sel.canceled=t.canceled;if(t.stops.some(s=>s.dep))sel.plan=futurePlan({id:t.id,date:sel.date,route:sel.plan.route,S:t.stops})}
}
function drawFound(){
  const q=$("find").value.trim().toLowerCase();let l=[...names].sort((x,y)=>x.n.localeCompare(y.n)).filter(s=>s.id!=="86");
  if(q)l=l.filter(s=>s.n.toLowerCase().includes(q)).sort((x,y)=>y.n.toLowerCase().startsWith(q)-x.n.toLowerCase().startsWith(q));
  else{let r=null;try{r=localStorage.lirrStation}catch{}const s=l.find(s=>s.id===r);if(s)l=[s,...l.filter(x=>x!==s)]}
  $("found").replaceChildren(...(l.length?l.map(s=>{const b=el("button","",s.n);b.onclick=()=>openStation(s.id);return b}):[el("p","none","No LIRR station by that name.")]));
}
$("find").oninput=drawFound;$("find").onkeydown=e=>{if(e.key==="Enter")$("found").querySelector("button")?.click()};

/* ---------- alerts ---------- */
async function pollAlerts(){try{alerts=await fetchAlerts();alertsOK=true}catch(e){console.error(e);alertsOK=false}drawAlerts();if(station)drawBoard()}
const day=t=>new Date(t*1000).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"America/New_York"});
function when(a,now){
  const p=nextPeriod(a,now);if(!p)return"";const[s,e]=p,later=a.periods.filter(x=>x[0]>s).length;
  const end=e===Infinity?"":(day(e)===day(s)||e-s<43200&&s>now?clock(e):`${day(e)}, ${clock(e)}`);
  return(s<=now?(end?"Until "+(day(e)===day(now)?clock(e):`${day(e)}, ${clock(e)}`):"In effect now"):`${day(s)}, ${clock(s)}`+(end?` to ${end}`:""))+(later?`, and ${later} more ${later===1?"time":"times"}`:"");
}
function alertCard(a,now){
  const e=el("div","alert");e.append(el("p","t",a.title),el("p","w",when(a,now)));
  if(a.text){const d=el("details");d.append(el("summary","","Details"),el("p","",a.text));e.append(d)}return e;
}
const leaves=t=>{ // scheduled start; the feed sometimes leaves it out
  const s=t.plan.S[0],x=s.dep?s.dep-(s.delay||0):timetable(dayOf(nowS())).get(t.plan.id)?.start;return x?clock(x)+" ":"Train ";
};
let alertKey="";
function drawAlerts(){
  const now=nowS(),late=[...trains.values()].filter(t=>lateBy(t)>=6).sort((x,y)=>lateBy(y)-lateBy(x)),on=alerts.filter(a=>activeAt(a,now)),soon=alerts.filter(a=>!activeAt(a,now)&&nextPeriod(a,now)&&nextPeriod(a,now)[0]<now+14*86400).sort((x,y)=>nextPeriod(x,now)[0]-nextPeriod(y,now)[0]);
  const n=late.length+on.filter(a=>!standing(a)).length;$("alertBtn").textContent=n?`Alerts (${n})`:"Alerts";
  const key=JSON.stringify([late.map(t=>[t.plan.id,lateBy(t)]),on.map(a=>a.id),soon.map(a=>a.id),alertsOK,Math.floor(now/600)]);if(key===alertKey)return;alertKey=key;
  const out=[el("h3","","Late trains")];
  if(late.length)for(const t of late){const S=t.plan.S,b=el("button"),i=el("i");i.style.background=ink(t.plan.route);b.append(i,`${leaves(t)}to ${RAIL.stops[S[S.length-1].id][0]}`,el("b","",lateBy(t)+" min"));b.onclick=()=>trains.has(t.plan.id)&&select(trains.get(t.plan.id));out.push(b)}
  else out.push(el("p","none",feedOK?"No trains are 6 or more minutes late.":"No live train data right now."));
  out.push(el("h3","","Service alerts"));
  if(alertsOK===false)out.push(el("p","none","Can't reach the MTA's alerts. Trying again."));
  else if(!on.length)out.push(el("p","none",alertsOK?"None right now.":"Loading"));
  out.push(...on.map(a=>alertCard(a,now)));
  if(soon.length)out.push(el("h3","","Coming up"),...soon.map(a=>alertCard(a,now)));
  $("alerts").replaceChildren(...out);
}

/* ---------- frame loop ---------- */
let last=performance.now(),dirty=true,lastDraw=0,lastText=0,lastLabels=0,slow=0,pace=33;
// Opening: the last eight minutes, replayed quickly, ending at the live positions. A touch skips it.
const INTRO=6000;let intro=calm?-1:0;
const behind=now=>{if(intro<=0)return 0;const u=(now-intro)/INTRO;if(u>=1){intro=-1;lastText=0;return 0}return HISTORY*(1-u)**1.7};
for(const e of["pointerdown","wheel","keydown"])addEventListener(e,()=>{if(intro>=0){intro=-1;lastText=0;dirty=true}},{passive:true,capture:true});
let paused=false; // while the 3D ride covers the map
function pause(p){if(paused&&!p){last=performance.now();dirty=true;requestAnimationFrame(frame)}paused=p;$("map").inert=$("labels").inert=p}
let ride3dFiles=null;
function open3d(id){ // the ride's code and data load the first time someone opens it
  const b=$("cabBtn"),say=b.textContent;b.textContent="Loading";
  const add=(tag,o)=>new Promise((ok,no)=>{const e=Object.assign(document.createElement(tag),o);e.onload=ok;e.onerror=no;document.head.append(e)});
  ride3dFiles??=Promise.all([add("link",{rel:"stylesheet",href:"ride/ride.css"}),add("script",{src:"ride/world.js"})]).then(()=>add("script",{src:"ride/ride.js"}));
  ride3dFiles.then(()=>window.ride3d.start(id)).catch(()=>{ride3dFiles=null;$("status").textContent="The 3D ride couldn't load. Check your connection and try again"}).finally(()=>b.textContent=say);
}
$("cabBtn").onclick=()=>open3d(sel?.plan?.id);
addEventListener("ride3dclose",()=>$("cabBtn").focus());
function frame(now){
  if(paused)return;requestAnimationFrame(frame);
  const dt=Math.min(2,(now-last)/1000);last=now;
  // a device that can't keep up gets fewer pixels, then fewer frames
  slow=dt<.5?slow*.96+dt*.04:slow;if(slow>.05&&now>12000){slow=0;if(map.getPixelRatio()>1)map.setPixelRatio(1);else pace=80}
  if(ride&&sel)rideCam(now);
  if(!dirty&&!ride&&now-lastDraw<(calm&&map.getZoom()<13?120:pace)-4)return;
  const step=Math.min(5,(now-lastDraw)/1000);lastDraw=now;const moved=dirty;dirty=false;
  if(intro===0&&trains.size)intro=now;
  const lag=behind(now),t=nowS()-lag;
  for(const k of trains.values()){
    const before=k.d;
    if(lag>0){k.d=wasAt(k.plan,t);k.to=null}
    else{
      const to=distAt(k.plan,t),gap=to-k.d;
      if(Math.abs(gap)>4000||calm)k.d=to;
      else{const v=(to-(k.to??to));k.d+=Math.max(0,v)*(gap<0?.4:1)+(gap>0?gap:gap<-1200?gap:0)*(1-Math.exp(-step/8))}
      k.to=to;
    }
    // the trail is ground really covered; its light runs only while the train does
    const speed=lag>0?(k.d>before?20:0):Math.max(0,distAt(k.plan,t+4)-distAt(k.plan,t-4))/8;
    k.v=(k.v??speed)+(speed-(k.v??speed))*Math.min(1,step*2);k.phase=((k.phase||0)+step*Math.min(1.5,.35+k.v/22))%1;k.tail=wasAt(k.plan,t-HISTORY);
  }
  if(now-lastText>1000){lastText=now;status();if(sel)drawSheet();if(station)drawBoard();theme()}
  map.triggerRepaint();if(moved||ride||lag||now-lastLabels>100){lastLabels=now;drawLabels()}
}
map.on("load",()=>{
  map.addLayer(trainLayer);theme();poll();pollAlerts();setInterval(()=>{if(!document.hidden)poll()},POLL_MS);setInterval(()=>{if(!document.hidden)pollAlerts()},60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){poll();pollAlerts()}});
  window.lirr={map,trains,select,openStation,carsOf,lateBy,ink,pause,get night(){return night},pos:t=>ll(t),behind:()=>intro,wasAt,get feed(){return feed}};requestAnimationFrame(frame);
});
map.on("error",e=>console.error(e.error||e));
}
