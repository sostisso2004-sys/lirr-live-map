// Departure boards and service alerts.
const ALERTS_URL="https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Flirr-alerts.json";
const nyParts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
const ny=t=>Object.fromEntries(nyParts.formatToParts(new Date(t*1000)).map(p=>[p.type,p.value]));
const dayOf=t=>{const p=ny(t);return p.year+p.month+p.day};
function dayBase(d){ // timetable times count from noon minus 12 hours, which stays right when the clocks change
  const g=Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6),17)/1000;return g-(+ny(g).hour-12)*3600-43200;
}
const dayTrips=new Map();
function timetable(d){
  if(dayTrips.has(d))return dayTrips.get(d);
  const base=dayBase(d),on=TIMES.days.map(l=>l.includes(d)),m=new Map();
  for(const[id,route,dir,sv,pat,start]of TIMES.trips)if(on[sv])m.set(id,{id,route,dir,date:d,pat,start:base+start*60});
  dayTrips.set(d,m);return m;
}
function schedStops(s){const[ids,off]=TIMES.patterns[s.pat];return ids.map((id,i)=>({id,arr:s.start+off[i]*60,dep:s.start+off[i]*60,delay:null,track:""}))}
const known=new Set(TIMES.trips.map(t=>t[0]));
const HORIZON=6*3600;
function timetableFits(feed){ // false once the MTA has moved to a newer timetable than the one packed here
  const n=feed.trips.filter(t=>known.has(t.id)).length;return !feed.trips.length||n>=feed.trips.length/2;
}
function departures(stop,feed,now,waiting){
  const out=[],seen=new Set();
  for(const t of feed.trips){
    const date=t.date||dayOf(now);seen.add(t.id+date);
    const plan=known.has(t.id)?timetable(date).get(t.id):null;
    let S=t.stops;if(t.canceled&&plan&&!S.some(s=>s.dep||s.arr))S=schedStops(plan);
    const i=S.findIndex(s=>s.id===stop);if(i<0||i===S.length-1)continue;
    const s=S[i],time=s.dep||s.arr;if(!time)continue;
    const held=i===0&&waiting(t.id);
    if((time<now-20&&!held)||time>now+HORIZON)continue;
    out.push({id:t.id,date,route:t.route||plan?.route||"",dir:t.dir??plan?.dir??0,S,time,delay:s.delay,track:s.track,canceled:t.canceled,live:true,held:held&&time<now});
  }
  if(timetableFits(feed))for(const d of new Set([dayOf(now-86400),dayOf(now),dayOf(now+HORIZON)]))for(const p of timetable(d).values()){
    if(seen.has(p.id+d)||p.start>now+HORIZON||p.start<now-5*3600)continue;
    const[ids,off]=TIMES.patterns[p.pat],i=ids.indexOf(stop);if(i<0||i===ids.length-1)continue;
    const time=p.start+off[i]*60;if(time<now||time>now+HORIZON)continue;
    out.push({id:p.id,date:d,route:p.route,dir:p.dir,sched:p,time,delay:null,track:"",canceled:false,live:false});
  }
  return out.sort((x,y)=>x.time-y.time);
}
function readAlerts(j){
  const en=x=>(x?.translation||[]).find(t=>t.language==="en")?.text||x?.translation?.[0]?.text||"";
  return(j.entity||[]).filter(e=>e.alert).map(e=>{const a=e.alert,inf=a.informed_entity||[];
    return{id:e.id,type:a["transit_realtime.mercury_alert"]?.alert_type||"",title:en(a.header_text).trim(),text:en(a.description_text).replace(/^\s*what.s happening\?\s*$/gim,"").replace(/\n\s*\n+/g,"\n").trim(),
      periods:(a.active_period||[]).map(p=>[+p.start||0,+p.end||Infinity]).sort((x,y)=>x[0]-y[0]),
      routes:[...new Set(inf.map(i=>i.route_id).filter(Boolean))],stops:[...new Set(inf.map(i=>i.stop_id).filter(Boolean))],trips:[...new Set(inf.map(i=>i.trip?.trip_id).filter(Boolean))]}});
}
async function fetchAlerts(){
  if(RELAY){const a=(await fromRelay(45000)).alerts;if(!a)throw new Error("No alerts from the relay");return readAlerts(a)}
  const r=await fetch(ALERTS_URL,{cache:"no-store",signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error("The MTA alerts answered "+r.status);
  return readAlerts(await r.json());
}
const activeAt=(a,t)=>!a.periods.length||a.periods.some(p=>p[0]<=t&&p[1]>t);
const nextPeriod=(a,t)=>a.periods.find(p=>p[1]>t);
const standing=a=>a.periods.some(p=>p[1]-p[0]>14*86400); // in place for weeks, not news
function alertsFor(alerts,stop,now){ // now, or starting within a day
  const routes=TIMES.routes[stop]||[];
  return alerts.filter(a=>{const p=a.periods.length?nextPeriod(a,now):[0];return p&&p[0]<now+86400&&(a.stops.length?a.stops.includes(stop):!a.trips.length&&a.routes.some(r=>routes.includes(r)))});
}
