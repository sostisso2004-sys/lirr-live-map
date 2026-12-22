# LIRR delay recorder
Records how late every LIRR train runs, from the MTA's live feed. `data/` gets one CSV per service day and one row per train.

- `final_delay`, `max_delay` and `stop_delays` (`stop_id:seconds`) are in seconds; negative means early. Stop and route ids match the MTA's LIRR timetable. Times are Unix seconds.
- `status` is `finished`, `canceled` or `running`. A past day's train still marked `running` never reported its last stop, so use its last value in `stop_delays`.
- The feed often leaves out some stops, so `stops_seen` can be lower than `stops_total`.

The Cloudflare Worker keeps a copy of the feed every 10 minutes for three weeks. GitHub Actions runs `record.py` about once an hour to turn new copies into rows, so a late or skipped run loses nothing. To run it yourself from the top folder: `pip install -r recorder/requirements.txt`, then `python recorder/record.py`.

Not affiliated with the MTA.
