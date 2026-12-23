"use strict";
// Test page: a camera follows a live train over Google's 3D imagery. It is separate from the map on purpose:
// Google's terms don't allow its maps next to, or linked with, a map that isn't Google's.
{
const $=id=>document.getElementById(id),now=()=>Date.now()/1000,CAR=25.9,KEY="heliKey",clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),turn=(a,b)=>((b-a+540)%360)-180;
const trains=new Map(),p={x:0,y:0},q={x:0,y:0};let carsBy=new Map(),map=null,lib=null,id=null,at=null,head=null,yaw=35,tilt=64,range=430,circling=!matchMedia("(prefers-reduced-motion: reduce)").matches,touched=0,last=0,text=0,feedOK=null,ready=null; // null: camera not placed yet, false: placed and holding still while the first imagery loads
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York"}).format(new Date()).replaceAll("-","");
const carsOf=t=>carsBy.get((t.plan.date||today())+"_"+t.plan.num)||Array.from({length:8},()=>({})); // 8 when the count is not reported
const name=s=>RAIL.stops[s.id][0],lon=x=>x/KX-73,lat=y=>y/KY+40.7;
const ground=(shape,d)=>{const z=GROUND.z[SHAPES.indexOf(shape)],u=clamp(d/GROUND.step,0,z.length-1.001),i=Math.floor(u);return z[i]+(z[i+1]-z[i])*(u-i)};
const spot=(t,d)=>{pointAt(t.plan.shape,d,p);return{lat:lat(p.y),lng:lon(p.x)}};
const course=(t,d,s=13)=>{pointAt(t.plan.shape,d-s,p);pointAt(t.plan.shape,d+s,q);return(Math.atan2(q.x-p.x,q.y-p.y)*180/Math.PI+360)%360};
const under=t=>{const c=spot(t,smoothAt(t.plan,now()));return c.lng<-73.932||c.lng<-73.905&&c.lat<40.69}; // the East River and Brooklyn tunnels
async function poll(){
  try{
    const[f,c]=await Promise.all([fetchFeed(),fetchCars().catch(()=>carsBy)]),live=new Set();carsBy=c;
    for(const t of f.trips){const plan=planTrain(t,now());if(!plan)continue;live.add(t.id);const o=trains.get(t.id);if(o)o.plan=plan;else trains.set(t.id,{plan,cars:[]})}
    for(const[k,t]of trains)if(!live.has(k)){clear(t);trains.delete(k)}feedOK=true;
  }catch(e){console.error(e);feedOK=false}
}
function choose(skip){ // moving trains with the longest trip still ahead, above ground
  const l=[...trains].filter(([k,t])=>k!==skip&&!t.plan.waiting&&!under(t)).map(([k,t])=>[k,t.plan.w.at(-1)[1]-smoothAt(t.plan,now())]).sort((a,b)=>b[1]-a[1]),near=l.filter(([k])=>spot(trains.get(k),smoothAt(trains.get(k).plan,now())).lng<-73.35);if(near.length)l.splice(0,1e9,...near); // the busier west end first
  return l.length?l[skip?Math.floor(Math.random()*Math.min(8,l.length)):0][0]:null;
}
function board(k){id=k;at=null;head=null;text=0}
const clear=t=>{for(const m of t.cars)m.remove();t.cars=[];t.tag?.remove();t.tag=null};
function draw(t,center,mine){
  const list=carsOf(t),n=list.length;
  if(t.cars.length!==n||t.kinds!==list.map(c=>c.engine?"e":c.double?"d":"s").join("")){clear(t);t.kinds=list.map(c=>c.engine?"e":c.double?"d":"s").join("");t.cars=list.map(c=>{const m=new lib.Model3DElement({src:new URL(`helicopter/${c.engine?"engine":c.double?"double":"single"}.glb`,location.href).href,altitudeMode:"RELATIVE_TO_MESH",position:{lat:40.7,lng:-73.5,altitude:0}});map.append(m);return m})}
  t.cars.forEach((m,i)=>{const d=center+(n/2-i-.5)*CAR;m.position={...spot(t,d),altitude:.1};m.orientation={heading:course(t,d,8.6),tilt:0,roll:0}});
  if(mine&&lib.Marker3DElement){t.tag??=(m=>(map.append(m),m))(new lib.Marker3DElement({altitudeMode:"RELATIVE_TO_GROUND",extruded:true,drawsWhenOccluded:true,label:"to "+name(t.plan.S.at(-1)),position:{lat:40.7,lng:-73.5,altitude:45}}));t.tag.position={...spot(t,center),altitude:45}}
  else if(!mine&&t.tag){t.tag.remove();t.tag=null}
}
function frame(ms){
  requestAnimationFrame(frame);const dt=clamp((ms-last)/1000,0,.25);last=ms;let t=trains.get(id);
  if(!t){const k=choose();if(k){board(k);t=trains.get(k)}}
  if(!t){if(ms-text>500){text=ms;$("to").textContent=feedOK===false?"Can't reach the train data. Trying again":"Finding a train";$("next").textContent=""}return}
  // follow the live position without jumps
  const want=smoothAt(t.plan,now()),v=Math.max(0,smoothAt(t.plan,now()+1)-want);
  at=at===null||Math.abs(want-at)>600?want:Math.max(at,at+(v+(want-at)/5)*dt);
  const c=course(t,at,60);head=head===null?c:head+turn(head,c)*(1-Math.exp(-dt*1.2));if(circling&&Date.now()-touched>2500)yaw=(yaw+dt*3)%360;
  if(ready||ready===null){if(ready===null)ready=false;
  map.center={...spot(t,at),altitude:ground(t.plan.shape,at)+7};map.range=range;map.tilt=tilt;map.heading=(head+yaw+720)%360}
  if(ready)draw(t,at,true);
  if(ready&&ms-(frame.others||0)>120){frame.others=ms;const a=spot(t,at);let n=0;for(const[k,o]of trains){if(k===id)continue;const d=smoothAt(o.plan,now()),b=spot(o,d);if(n<3&&!under(o)&&Math.hypot((a.lat-b.lat)*KY,(a.lng-b.lng)*KX)<1800){n++;draw(o,d,false)}else if(o.cars.length||o.tag)clear(o)}}
  if(ms-text>500){text=ms;const s=t.plan.S,x=s.find(s=>s.d>at+30),late=x?.delay==null?0:Math.round(x.delay/60),w=x?(x.arr||x.dep)-now():0;
    document.body.style.setProperty("--c",RAIL.routes[t.plan.route]?.[1]||"#4d5357");$("to").textContent=`to ${name(s.at(-1))}, train ${t.plan.num}`;
    $("next").textContent=under(t)?"In the tunnel, so there's nothing to see from the air":`${Math.round(v*2.237)} mph. ${x?`Next stop ${name(x)}, ${w<45?"arriving now":Math.round(w/60)+" min"}`:"Last stop"}${late>0?`, ${late} min late`:""}`}
}
/* ---------- key and start ---------- */
const save=k=>{try{k?localStorage.setItem(KEY,k):localStorage.removeItem(KEY)}catch{}},saved=()=>{try{return localStorage.getItem(KEY)}catch{return null}};
function ask(msg=""){$("setup").hidden=false;$("view").hidden=$("bar").hidden=true;$("err").textContent=msg}
function fail(msg){save(null);sessionStorage.setItem("heliErr",msg);location.reload()} // Google's script can only start once per page
async function start(key){
  $("setup").hidden=true;$("view").hidden=$("bar").hidden=false;$("say").textContent="Loading Google's 3D imagery";
  window.gm_authFailure=()=>fail("Google didn't accept that key. Check that you copied all of it.");
  try{
    await new Promise((ok,no)=>{window.heliReady=ok;const s=document.createElement("script");s.src="https://maps.googleapis.com/maps/api/js?"+new URLSearchParams({key,v:"weekly",loading:"async",callback:"heliReady"});s.onerror=()=>no(new Error("Google's map couldn't load. Check your connection and reload."));document.head.append(s)});
    lib=await google.maps.importLibrary("maps3d");
    map=new lib.Map3DElement({center:{lat:40.7,lng:-73.6,altitude:20},range:9000,tilt,heading:0,mode:"SATELLITE",defaultUIHidden:true});
    map.addEventListener("gmp-error",()=>{$("say").textContent="Google's 3D imagery couldn't start. The key may have reached today's limit, or this device may not support it."});
    const go=()=>{if(ready===false){ready=true;$("say").textContent=""}};
    map.addEventListener("gmp-steadychange",e=>{if(e.isSteady)go()});
    setTimeout(()=>{if(ready)return;go();$("say").textContent="Google is slow to answer. If no imagery shows up, the key may be mistyped or past today's limit. Press Remove key to try another."},25000);
    $("view").prepend(map);await poll();setInterval(()=>{if(!document.hidden)poll()},POLL_MS);document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll()});last=performance.now();requestAnimationFrame(frame);
  }catch(e){console.error(e);$("say").textContent=e.message}
}
$("setup").onsubmit=e=>{e.preventDefault();const k=$("key").value.trim();if(!k)return;save(k);start(k)};
$("forget").onclick=()=>{save(null);location.reload()};$("swap").onclick=()=>{const k=choose(id);if(k)board(k)};
const orbit=()=>{$("orbit").textContent=circling?"Stop circling":"Circle";$("orbit").setAttribute("aria-pressed",String(circling))};$("orbit").onclick=()=>{circling=!circling;orbit()};orbit();
const g=$("grab"),pts=new Map();let pinch=0;
g.onpointerdown=e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);g.setPointerCapture(e.pointerId);touched=Date.now()};
g.onpointermove=e=>{const a=pts.get(e.pointerId);if(!a)return;const dx=e.clientX-a[0],dy=e.clientY-a[1];a[0]=e.clientX;a[1]=e.clientY;touched=Date.now();
  if(pts.size===2){const[m,n]=[...pts.values()],d=Math.hypot(m[0]-n[0],m[1]-n[1]);if(pinch)range=clamp(range*pinch/d,120,4000);pinch=d;return}yaw=(yaw+dx*.3)%360;tilt=clamp(tilt-dy*.2,10,82)};
g.onpointerup=g.onpointercancel=e=>{pts.delete(e.pointerId);pinch=0};
g.addEventListener("wheel",e=>{e.preventDefault();range=clamp(range*Math.exp(e.deltaY*.001),120,4000)},{passive:false});
g.onkeydown=e=>{const k={ArrowLeft:()=>yaw-=5,ArrowRight:()=>yaw+=5,ArrowUp:()=>tilt=clamp(tilt-3,10,82),ArrowDown:()=>tilt=clamp(tilt+3,10,82),"+":()=>range=clamp(range*.85,120,4000),"=":()=>range=clamp(range*.85,120,4000),"-":()=>range=clamp(range*1.18,120,4000)}[e.key];if(k){k();touched=Date.now();e.preventDefault()}};
window.heli={get state(){return{id,at,want:trains.get(id)&&smoothAt(trains.get(id).plan,now()),yaw,tilt,range,n:trains.size,cars:trains.get(id)?.cars.length}}};
const err=sessionStorage.getItem("heliErr");sessionStorage.removeItem("heliErr");const k=saved();k&&!err?start(k):ask(err||"");
}
