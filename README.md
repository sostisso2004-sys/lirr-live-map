# LIRR Live Train Map
Every Long Island Rail Road train on a 3D map, with departure boards, delays, service alerts, and car counts and crowding for each train.

Car details come from the system behind the MTA's TrainTime app, which is not an official public feed. If it stops answering, the rest of the map keeps working.

**Map:** https://lirr-live-train-map.nyrails.workers.dev/

- `map/`: the map. It reads the MTA's live feed in your browser. `python3 map/build.py` packs it into one page.
- `worker/index.js`: the relay. As a Cloudflare Worker (`wrangler.jsonc`) it fetches the MTA's data and hands visitors that copy, as the MTA's terms require. `build.sh` builds the site there into `site/`.
- `moved/`: the page at the old GitHub address, which forwards here.
- `recorder/`: saves how late every train runs, on a schedule.
- `data/`: the recordings, one CSV per service day. Columns are explained in `recorder/README.md`.

The timetable packed into the map runs through February 28, 2027. `map/tools/` holds the scripts that prepared the map data; their paths point at the original work folder.

Not affiliated with the MTA. Train data: MTA. Map data: OpenStreetMap contributors and Overture Maps (ODbL). Built with MapLibre GL JS (BSD-3-Clause) and three.js (MIT).

## 3D ride
`static/ride/` is the driver's view. It loads only when someone presses "3D ride". `freeport.json` holds the stretch from Valley Stream to Freeport and is made by `map/tools/ride.py` from Overture Maps extracts and public terrain tiles. Buildings, their heights, roads, tracks, platforms and terrain are real; colors, windows, roof styles, parked cars and most trees are filled in.

## Helicopter view (test)
`/helicopter.html` follows a live train over Google's 3D imagery. Each tester pastes their own Google key, which stays in their browser; never commit a key here. The page isn't linked from the map because Google's terms don't allow its maps to be used near, or linked with, a map that isn't Google's.
