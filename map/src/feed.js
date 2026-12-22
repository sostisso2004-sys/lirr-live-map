// Reads the MTA's live LIRR feed (GTFS-Realtime, a protobuf format) in the browser.
const FEED_URL="https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/lirr%2Fgtfs-lirr";
function pb(buf){ // one protobuf message -> {fieldNumber:[values]}
  const v=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),out={};let i=0;
  const varint=()=>{let r=0n,s=0n,b;do{b=buf[i++];r|=BigInt(b&127)<<s;s+=7n}while(b&128);return Number(BigInt.asIntN(64,r))};
  while(i<buf.length){
    const key=varint(),f=key>>>3,w=key&7;let x;
    if(w===0)x=varint();
    else if(w===2){const n=varint();x=buf.subarray(i,i+n);i+=n}
    else if(w===5){x=v.getFloat32(i,true);i+=4}
    else if(w===1){x=v.getFloat64(i,true);i+=8}
    else throw new Error("Unexpected data in the feed");
    (out[f]??=[]).push(x);
  }
  return out;
}
const utf=new TextDecoder(),str=b=>b?utf.decode(b):"",one=(m,f)=>m[f]?.[0],sub=(m,f)=>m[f]?pb(m[f][0]):null;
function decodeFeed(bytes){
  const msg=pb(bytes),trips=new Map();
  const get=t=>{const id=str(one(t,1));if(!trips.has(id))trips.set(id,{id,date:str(one(t,3)),dir:one(t,6)??null,route:"",canceled:false,stops:[],veh:null});return trips.get(id)};
  for(const e of msg[2]||[]){
    const ent=pb(e),tu=sub(ent,3),vp=sub(ent,4);
    if(tu){
      const td=sub(tu,1),t=get(td);t.route=str(one(td,5));t.dir=one(td,6)??null;t.canceled=one(td,4)===3;
      t.stops=(tu[2]||[]).map(b=>{const s=pb(b),a=sub(s,2),d=sub(s,3),x=sub(s,1005);
        return{id:str(one(s,4)),arr:(a&&one(a,2))||0,dep:(d&&one(d,2))||0,delay:(a&&one(a,1))??(d&&one(d,1))??null,track:x?str(one(x,1)):"",skip:one(s,5)===1}}).filter(s=>!s.skip);
    }
    if(vp){
      const p=sub(vp,2);
      get(sub(vp,1)).veh={lat:p?one(p,1):null,lon:p?one(p,2):null,status:one(vp,4)??2,time:one(vp,5)||0,stop:str(one(vp,7)),lead:vp[8]?str(one(sub(vp,8),2)):""};
    }
  }
  return{time:one(pb(msg[1][0]),3),trips:[...trips.values()]};
}
async function fetchFeed(){
  if(RELAY)return decodeFeed(Uint8Array.from(atob((await fromRelay(3000)).feed),c=>c.charCodeAt(0)));
  const r=await fetch(FEED_URL,{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error("The MTA feed answered "+r.status);
  return decodeFeed(new Uint8Array(await r.arrayBuffer()));
}
