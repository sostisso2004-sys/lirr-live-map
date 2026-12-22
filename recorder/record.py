#!/usr/bin/env python3
"""Records how late every LIRR train runs.

Updates data/YYYY-MM-DD.csv, one row per train per service day. The feed drops a train
roughly 35 minutes after it finishes, so the map's Cloudflare Worker keeps a copy of the
feed every 10 minutes. Each run reads the copies made since the last run, then the live
feed. Delays are in seconds; negative is early.
"""
import csv
import pathlib
import sys
import time
import urllib.error
import urllib.request

from google.transit import gtfs_realtime_pb2 as gtfs

FEED = "https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/lirr%2Fgtfs-lirr"
SNAPSHOTS = "https://lirr-live-train-map.sostisso2004.workers.dev/api/snapshot/"
SLOT = 600  # seconds between copies
KEPT = 20 * 86400  # how far back copies are available
FIELDS = ["date", "trip_id", "route_id", "direction", "origin", "destination",
          "scheduled_start", "scheduled_end", "status", "final_delay", "max_delay",
          "stops_seen", "stops_total", "stop_delays", "last_seen"]


def download(url=FEED, tries=3):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "lirr-delay-recorder"})
            with urllib.request.urlopen(req, timeout=15) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if n == tries - 1:
                raise
            time.sleep(3)
        except OSError:
            if n == tries - 1:
                raise
            time.sleep(3)


def observe(raw):
    """Feed bytes -> (feed time, one record per train that has started or was canceled)."""
    msg = gtfs.FeedMessage()
    msg.ParseFromString(raw)
    now, rows = msg.header.timestamp, []
    canceled = gtfs.TripDescriptor.CANCELED
    skipped = gtfs.TripUpdate.StopTimeUpdate.SKIPPED
    for e in msg.entity:
        if not e.HasField("trip_update"):
            continue
        u, trip = e.trip_update, e.trip_update.trip
        stops = list(u.stop_time_update)
        if not stops:
            continue
        passed, skips, first, last = {}, [], None, None
        for i, s in enumerate(stops):
            if s.schedule_relationship == skipped:
                skips.append(s.stop_id)
                continue
            # The last stop only has an arrival; elsewhere, lateness is measured on departure.
            ev = s.arrival if i == len(stops) - 1 or not s.departure.time else s.departure
            if not ev.time:
                continue
            due = ev.time - ev.delay
            if i == 0:
                first = due
            if i == len(stops) - 1:
                last = due
            if ev.time <= now:
                passed[s.stop_id] = ev.delay
        is_canceled = trip.schedule_relationship == canceled
        if not passed and not is_canceled:
            continue
        done = stops[-1].stop_id in passed
        rows.append(dict(
            date=trip.start_date, trip_id=trip.trip_id, route_id=trip.route_id,
            direction="west" if trip.direction_id else "east",
            origin=stops[0].stop_id, destination=stops[-1].stop_id,
            scheduled_start=first or "", scheduled_end=last or "",
            status="canceled" if is_canceled else "finished" if done else "running",
            passed=passed, skips=skips, stops_total=len(stops), last_seen=now))
    return now, rows


def unpack(text):
    return {k: int(v) for k, v in (p.split(":") for p in text.split())}


def merge(old, new):
    """Keep every stop seen so far; the newest reading of a stop wins."""
    delays = unpack(old["stop_delays"]) if old else {}
    delays.update(new["passed"])
    row = {k: new.get(k, "") for k in FIELDS}
    if old:
        for k in ("scheduled_start", "scheduled_end"):
            row[k] = row[k] or old[k]
        if old["status"] == "finished" and new["status"] == "running":
            row["status"] = "finished"
    row["final_delay"] = delays.get(new["destination"], "") if row["status"] == "finished" else ""
    row["max_delay"] = max(delays.values()) if delays else ""
    row["stops_seen"] = len(delays)
    row["stop_delays"] = " ".join(f"{k}:{v}" for k, v in delays.items())
    return row


def save(rows, folder):
    folder.mkdir(parents=True, exist_ok=True)
    changed = 0
    for date in sorted({r["date"] for r in rows if r["date"]}):
        path = folder / f"{date[:4]}-{date[4:6]}-{date[6:]}.csv"
        have = {}
        if path.exists():
            with path.open(newline="") as f:
                have = {r["trip_id"]: r for r in csv.DictReader(f)}
        for r in rows:
            if r["date"] != date:
                continue
            old = have.get(r["trip_id"])
            row = {k: str(v) for k, v in merge(old, r).items()}
            if not old or any(old[k] != row[k] for k in FIELDS if k != "last_seen"):
                have[r["trip_id"]] = row
                changed += 1
        tmp = path.with_suffix(".tmp")
        with tmp.open("w", newline="") as f:
            w = csv.DictWriter(f, FIELDS, lineterminator="\n")
            w.writeheader()
            w.writerows(sorted(have.values(), key=lambda r: r["trip_id"]))
        tmp.replace(path)
    return changed


def catch_up(folder):
    """Read every copy of the feed made since the last run, oldest first."""
    mark = folder / "last_snapshot.txt"
    newest = int(time.time()) // SLOT * SLOT
    slot = int(mark.read_text()) + SLOT if mark.exists() else newest - 6 * SLOT
    slot, found, missing = max(slot, newest - KEPT), 0, 0
    while slot <= newest:
        raw = download(f"{SNAPSHOTS}{slot}")
        if raw:
            save(observe(raw)[1], folder)
            found += 1
            mark.write_text(f"{slot}\n")
        else:
            missing += 1
        slot += SLOT
    print(f"{found} copies read, {missing} missing")


def main():
    folder = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data")
    folder.mkdir(parents=True, exist_ok=True)
    try:
        catch_up(folder)
    except OSError as e:  # the live feed below still counts
        print(f"Couldn't read the copies: {e}")
    now, rows = observe(download())
    age = time.time() - now
    if age > 900:
        sys.exit(f"The feed is {age / 60:.0f} minutes old, so it wasn't recorded")
    print(f"{len(rows)} trains seen, {save(rows, folder)} rows new or updated")


if __name__ == "__main__":
    main()
