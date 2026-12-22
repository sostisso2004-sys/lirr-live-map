// Car counts, car types and crowding, from the system behind the MTA's TrainTime app.
// It is not an official public feed, so everything here is optional: the map works without it.
const CARS_URL="https://backend-unified.mylirr.org/locations?geometry=NONE&railroad=LIRR";
const LEVELS={EMPTY:1,MANY_SEATS:2,FEW_SEATS:3,SRO:4,FULL:5};
const LEVEL_NAME=["Not reported","Lots of seats","Many seats","Few seats","Standing room only","Full"];
const LEVEL_COLOR=["#9aa5a3","#2a9d8f","#9ccb62","#f2c230","#ec7a2f","#c0273a"];
function readCars(list){ // -> Map("date_trainNumber" -> cars, front car first)
  const out=new Map();
  for(const t of Array.isArray(list)?list:[]){
    const cars=(t.consist?.cars||[]).map(c=>{
      const pax=Number.isFinite(c.passengers)?c.passengers:null;let level=LEVELS[c.loading]||0;
      // Only cars with weight sensors count riders. "Empty" without a count just means nobody measured it.
      if(level===1&&pax===null)level=0;
      return{engine:!!c.locomotive,double:/^C3/.test(c.type||""),pax,level};
    });
    if(cars.length&&t.train_num)out.set(String(t.run_date||"").replaceAll("-","")+"_"+t.train_num,cars);
  }
  return out;
}
async function fetchCars(){
  if(RELAY){const c=(await fromRelay(3000)).cars;if(!c)throw new Error("No car details from the relay");return readCars(c)}
  const r=await fetch(CARS_URL,{cache:"no-store",headers:{"Accept-Version":"3.0"},signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error("Car details answered "+r.status);return readCars(await r.json());
}
function describeCars(cars){
  if(!cars)return null;
  const p=cars.filter(c=>!c.engine),n=p.length,known=p.filter(c=>c.level),double=p.some(c=>c.double);
  let room="";
  if(known.length>=n*.75&&n){
    const all=known.every(c=>c.pax!==null),v=c=>all?c.pax:(c.level-1)*25;
    if(known.every(c=>c.level===1))room="Lots of seats in every car";
    else if(n<4)room="";
    else{
      const k=Math.ceil(n/3),avg=(a,b)=>{const l=p.slice(a,b).filter(c=>c.level);return l.length?l.reduce((s,c)=>s+v(c),0)/l.length:Infinity};
      const parts=[["front",avg(0,k),1,k],["middle",avg(k,n-k),k+1,n-k],["rear",avg(n-k,n),n-k+1,n]].sort((x,y)=>x[1]-y[1]);
      const spread=parts.filter(x=>x[1]<Infinity).at(-1)[1]-parts[0][1];
      room=spread<10?"About the same in every car":`Most room ${parts[0][0]==="middle"?"in the middle":"at the "+parts[0][0]}, cars ${parts[0][2]} to ${parts[0][3]}`;
      if(parts[0][2]>=parts[0][3])room=room.replace(/, cars.*/,"");
    }
  }
  return{n,double,known:known.length,room};
}
