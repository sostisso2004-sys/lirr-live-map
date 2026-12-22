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
export default{
  async fetch(request){
    const{pathname}=new URL(request.url);
    if(pathname!=="/api/live")return new Response("Not found",{status:404});
    if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Not allowed",{status:405});
    return live();
  }
};
