# LIRR live map
Every Long Island Rail Road train on a 3D map, with departure boards, delays and service alerts.

**Map:** https://sostisso2004-sys.github.io/lirr-live-map/

- `map/`: the map. It reads the MTA's live feed in your browser. `python3 map/build.py` packs it into one page.
- `recorder/`: saves how late every train runs, on a schedule.
- `data/`: the recordings, one CSV per service day. Columns are explained in `recorder/README.md`.

The timetable packed into the map runs through February 28, 2027. `map/tools/` holds the scripts that prepared the map data; their paths point at the original work folder.

Not affiliated with the MTA. Train data: MTA. Map data: OpenStreetMap contributors and Overture Maps (ODbL). Built with MapLibre GL JS (BSD-3-Clause) and three.js (MIT).
