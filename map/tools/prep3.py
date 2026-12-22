# Timetable for trains the live feed doesn't list yet
import csv,json,collections
G='/home/user/gtfs/';rd=lambda f:list(csv.DictReader(open(G+f,encoding='utf-8-sig')))
st=collections.defaultdict(list);m=lambda t:int(t[:-6])*60+int(t[-5:-3])
for r in rd('stop_times.txt'):st[r['trip_id']].append((int(r['stop_sequence']),r['stop_id'],m(r['departure_time'])))
days=collections.defaultdict(list)
for r in rd('calendar_dates.txt'):
    if r['exception_type']=='1':days[r['service_id']].append(r['date'])
sv=sorted(days);pat={};T=[];sr=collections.defaultdict(set)
for t in rd('trips.txt'):
    s=sorted(st[t['trip_id']]);k=(tuple(x[1] for x in s),tuple(x[2]-s[0][2] for x in s))
    T.append([t['trip_id'],t['route_id'],int(t['direction_id']),sv.index(t['service_id']),pat.setdefault(k,len(pat)),s[0][2]])
    for x in s:sr[x[1]].add(t['route_id'])
d=sorted({x for v in days.values() for x in v})
json.dump(dict(days=[days[s] for s in sv],patterns=[[list(a),list(b)] for a,b in pat],trips=T,routes={k:sorted(v) for k,v in sr.items()}),open('times.json','w'),separators=(',',':'))
print(d[0],d[-1],len(d),'dates',len(pat),'patterns',len(T))
