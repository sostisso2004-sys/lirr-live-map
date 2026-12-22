// On the public site every visitor reads our own relay (functions/api/live.js), one request for everything.
// Opened from disk, or on the old GitHub address, the page asks the MTA directly.
const RELAY=location.protocol!=="file:"&&!/(^|\.)github\.io$/.test(location.hostname);
const POLL_MS=RELAY?30000:20000;
let relayed=null;
function fromRelay(maxAge){
  if(!relayed||Date.now()-relayed.at>maxAge){
    const answer=(async()=>{const r=await fetch("/api/live",{signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error("The relay answered "+r.status);return r.json()})();
    relayed={at:Date.now(),answer};
  }
  return relayed.answer;
}
