// The relay: fetches the MTA's data at most once every 15 seconds per Cloudflare location and
// hands visitors that copy, so their browsers never contact the MTA. Runs as a Cloudflare Worker (wrangler.jsonc); the page itself is served from site/.
const FEED="https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/lirr%2Fgtfs-lirr";
const ALERTS="https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Flirr-alerts.json";
const CARS="https://backend-unified.mylirr.org/locations?geometry=NONE&railroad=LIRR";
const KEEP=5*60e3; // how long an old copy may stand in when a source stops answering
const last={feed:null,alerts:null,cars:null}; // newest good copy of each: {at, body}

function base64(buf){
  const b=new Uint8Array(buf);if(b.toBase64)return b.toBase64();
  let s="";for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s);
}
async function load(key,url,seconds,read,headers={}){
  if(last[key]&&Date.now()-last[key].at<seconds*1000)return;
  try{
    const r=await fetch(url,{headers,signal:AbortSignal.timeout(8000),cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":seconds,"300-599":0}}});
    if(!r.ok)throw new Error(`${key} answered ${r.status}`);
    last[key]={at:Date.now(),body:await read(r)};
  }catch(e){console.error(String(e));if(last[key]&&Date.now()-last[key].at>KEEP)last[key]=null}
}
const json=async r=>{const t=(await r.text()).trim();if(!/^[[{]/.test(t))throw new Error("Unexpected answer");return t};
async function refresh(){
  await Promise.all([
    load("feed",FEED,15,async r=>base64(await r.arrayBuffer())),
    load("alerts",ALERTS,60,json),
    load("cars",CARS,30,json,{"Accept-Version":"3.0"})]);
}
async function live(){
  await refresh();
  const h={"content-type":"application/json; charset=utf-8","cache-control":"public, max-age=10"};
  if(!last.feed)return new Response('{"error":"The MTA feed is not answering"}',{status:502,headers:{...h,"cache-control":"no-store"}});
  return new Response(`{"feed":"${last.feed.body}","alerts":${last.alerts?.body??"null"},"cars":${last.cars?.body??"null"}}`,{headers:h});
}
// Every 10 minutes a copy of the feed is kept for three weeks. recorder/record.py collects the copies,
// so delay history has no holes when GitHub starts a recording late.
const SLOT=600;
async function keepSnapshot(env,time){
  const slot=Math.floor(time/1000/SLOT)*SLOT;let r;
  for(let n=0;n<3;n++){
    try{r=await fetch(FEED,{signal:AbortSignal.timeout(8000)});if(r.ok)break}catch(e){console.error(String(e))}
  }
  if(!r?.ok)throw new Error("No snapshot for "+slot);
  await env.SNAPSHOTS.put("feed/"+slot,await r.arrayBuffer(),{expirationTtl:21*86400});
}
async function snapshot(env,slot){
  const body=await env.SNAPSHOTS.get("feed/"+slot,"arrayBuffer");
  return body?new Response(body,{headers:{"content-type":"application/x-protobuf","cache-control":"public, max-age=86400"}}):new Response("No snapshot",{status:404});
}
export default{
  async scheduled(event,env){await keepSnapshot(env,event.scheduledTime)},
  async fetch(request,env){
    const{pathname}=new URL(request.url);
    if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Not allowed",{status:405});
    const kept=pathname.match(/^\/api\/snapshot\/(\d{10})$/);if(kept)return snapshot(env,kept[1]);
    if(pathname!=="/api/live")return new Response("Not found",{status:404});
    return live();
  }
};
