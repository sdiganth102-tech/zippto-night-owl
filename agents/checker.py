"""Agent 2. Independently reconcile every cleaned record to the raw ZIP using stdlib only."""
import argparse
from collections import Counter, namedtuple
import csv
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from io import TextIOWrapper
import json
from pathlib import Path
from zipfile import ZipFile


IST = timezone(timedelta(hours=5, minutes=30))
LAUNCH = date(2026, 9, 28)
CITIES = {
    "bengaluru": "Bengaluru", "bangalore": "Bengaluru", "blr": "Bengaluru",
    "hyderabad": "Hyderabad", "hyd": "Hyderabad", "gurgaon": "Gurugram",
    "gurugram": "Gurugram", "mumbai": "Mumbai", "bombay": "Mumbai",
}
REFS = {
    "customers": "customer_id city signup_date",
    "stores": "store_id city night_enabled",
    "riders": "rider_id city",
    "experiment_assignment": "customer_id experiment_group assigned_at",
    "cost_rider_by_hour": "hour rider_cost_per_order",
}
RAW = ("order_id customer_id store_id rider_id city created_at source_system status gmv "
       "discount delivery_fee promo_code promised_minutes delivered_minutes is_test").split()
Event = namedtuple("Event", RAW)
OUTPUT = (set(RAW) - {"source_system", "created_at"}) | set(
    "created_at_ist refund_amount net_gmv on_time hour_ist hour_band since_launch experiment_group".split())


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def references(archive, folder, audit):
    tables = {}
    for name, schema in REFS.items():
        path = name + ".csv"
        header = schema.split()
        rows = {}
        count = 0
        with TextIOWrapper(archive.open(path), encoding="utf-8-sig") as handle:
            source = csv.reader(handle)
            check(next(source) == header, f"{name}: source columns")
            for count, row in enumerate(source, 1):
                values = [v.strip() for v in row]
                check(len(values) == len(header) and all(values), f"{name}: missing data at row {count}")
                key = values[0]
                check(rows.setdefault(key, values) == values, f"{name}: inconsistent key {key}")
        with (folder / path).open(encoding="utf-8-sig", newline="") as handle:
            clean = csv.reader(handle)
            check(next(clean) == header, f"{name}: output columns")
            seen = set()
            for row in clean:
                check(row and row[0] not in seen and row == rows.get(row[0]),
                      f"{name}: unexpected, changed or duplicate row {row[:1]}")
                seen.add(row[0])
            check(seen == rows.keys() and seen, f"{name}: missing records")
        audit["files"][name] = [count, len(rows)]
        tables[name] = rows
    for name in ["customers", "stores", "riders"]:
        check(all(r[1] in CITIES.values() for r in tables[name].values()), f"{name}: unknown city")
    check(all(r[2] in {"True", "False"} for r in tables["stores"].values()), "Invalid night flag")
    check(tables["customers"].keys() == tables["experiment_assignment"].keys(),
          "Assignment roster differs from customer roster")
    for key, group, assigned in tables["experiment_assignment"].values():
        check(group in {"free_delivery", "control"} and date.fromisoformat(assigned) == LAUNCH,
              f"Bad assignment for {key}")
        check(date.fromisoformat(tables["customers"][key][2]) <= LAUNCH, f"Signup after assignment: {key}")
    hourly = tables["cost_rider_by_hour"]
    check(set(hourly) == {str(i) for i in range(24)}, "Missing or invalid cost hour")
    check(all(Decimal(r[1]).is_finite() and Decimal(r[1]) > 0 for r in hourly.values()), "Invalid rider cost")
    return tables


def reconstruct(archive, audit):
    events, exact, spellings = {}, set(), set()
    stats = Counter()
    with TextIOWrapper(archive.open("orders.csv"), encoding="utf-8-sig") as handle:
        source = csv.reader(handle)
        check(next(source) == RAW, "Unexpected raw order schema")
        for row in source:
            event = Event(*row)
            oid = event.order_id
            check(oid and event.is_test in ("True", "False"), f"Invalid ID or test flag: {oid}")
            check(event.status in {"DELIVERED", "REFUNDED", "CANCELLED"}, f"Invalid status: {oid}")
            check((event.status == "DELIVERED") == bool(event.delivered_minutes), f"Delivery time: {oid}")
            stats["raw_orders"] += 1
            # Keep only unique raw representations for counting identical copies.
            exact.add(tuple(row))
            spellings.add(event.city)
            city = CITIES[event.city.strip().lower()]
            dt = datetime.fromisoformat(event.created_at)
            if event.source_system == "legacy_pos":
                check(dt.utcoffset() == timedelta(0), f"Invalid UTC offset: {oid}")
                local = dt.astimezone(IST)
                stats["utc"] += 1
                stats["band_changes"] += (dt.hour < 4) != (local.hour < 4)
                stats["date_changes"] += dt.date() != local.date()
            else:
                check(event.source_system == "app" and dt.tzinfo is None, f"Unexpected timestamp: {oid}")
                local = dt.replace(tzinfo=IST)
            stats["city_edits"] += city != event.city
            stats["raw_refunds"] += event.status == "REFUNDED"
            stats["raw_tests"] += event.is_test == "True"
            stats["raw_cancelled"] += event.status == "CANCELLED"
            stats["blank_promos"] += not event.promo_code
            stats["blank_delivery_times"] += not event.delivered_minutes
            canonical = event._replace(city=city, created_at=local, source_system="IST")
            check(events.setdefault(oid, canonical) == canonical, f"Conflicting source copies: {oid}")
    stats["raw_cities"] = len(spellings)
    stats["exact_copies"] = stats["raw_orders"] - len(exact)
    stats["duplicates"] = stats["raw_orders"] - len(events)
    del exact
    deliveries, refunds = {}, {}
    for key, ev in events.items():
        if ev.is_test == "True":
            stats["tests"] += 1
        elif ev.status == "CANCELLED":
            stats["cancelled"] += 1
        elif ev.status == "REFUNDED":
            original = key.removesuffix("-R")
            base = events.get(original)
            check(original != key and base and base.status == "DELIVERED" and base.is_test == "False"
                  and base.customer_id == ev.customer_id and base.store_id == ev.store_id
                  and base.city == ev.city and ev.created_at >= base.created_at
                  and -Decimal(base.gmv) <= Decimal(ev.gmv) < 0, f"Bad refund: {key}")
            refunds[original] = -Decimal(ev.gmv)
        else:
            deliveries[key] = ev
    stats["refunds"] = len(refunds)
    for key in ("tests", "cancelled", "utc", "band_changes", "date_changes"):
        stats.setdefault(key, 0)
    audit.update(stats)
    audit["files"]["orders"] = [stats["raw_orders"], len(deliveries)]
    return deliveries, refunds


def reconcile(folder, refs, orders, refunds):
    totals = Counter()
    buyers = set()
    with (folder / "orders.csv").open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        check(set(reader.fieldnames or []) == OUTPUT and len(reader.fieldnames) == len(OUTPUT),
              "Wrong columns in cleaned orders")
        for row in reader:
            key = row["order_id"]
            ev = orders.pop(key, None)
            check(ev is not None and None not in row, f"Extra, duplicate or malformed order: {key}")
            cust, store = refs["customers"][ev.customer_id], refs["stores"][ev.store_id]
            dt = ev.created_at
            night = dt.hour in (0, 1, 2, 3)
            post = dt.date() >= LAUNCH
            check(ev.city == cust[1] == store[1] == refs["riders"][ev.rider_id][1], f"City mismatch: {key}")
            check(date.fromisoformat(cust[2]) <= dt.date(), f"Order before signup: {key}")
            check(not night or (post and store[2] == "True"), f"Impossible night delivery: {key}")
            check(ev.customer_id != "C_TEST_QA" and not key.startswith("T"), f"Test customer: {key}")
            gmv, discount, fee = map(Decimal, (ev.gmv, ev.discount, ev.delivery_fee))
            refund = refunds.get(key, Decimal(0))
            check(gmv > 0 and 0 <= discount <= gmv and fee >= 0, f"Invalid amounts: {key}")
            promised, actual = Decimal(ev.promised_minutes), Decimal(ev.delivered_minutes)
            check(all(x > 0 and x == int(x) for x in [actual, promised]), f"Bad timing: {key}")
            expected = {
                "order_id": key, "customer_id": ev.customer_id, "store_id": ev.store_id,
                "rider_id": ev.rider_id, "city": ev.city, "status": "DELIVERED", "is_test": "False",
                "created_at_ist": dt.isoformat(), "gmv": f"{gmv:.2f}", "discount": f"{discount:.2f}",
                "delivery_fee": f"{fee:.2f}", "promo_code": ev.promo_code, "refund_amount": f"{refund:.2f}",
                "net_gmv": f"{gmv-refund:.2f}", "promised_minutes": str(int(promised)),
                "delivered_minutes": str(int(actual)), "on_time": str(actual <= promised),
                "hour_ist": str(dt.hour), "hour_band": "night" if night else "day",
                "since_launch": str(post), "experiment_group": refs["experiment_assignment"][ev.customer_id][1],
            }
            if row != expected:
                bad = [name for name in expected if expected[name] != row.get(name)]
                raise ValueError(f"{key}: differs from source in {bad}")
            totals["delivered"] += 1
            totals["since_launch"] += post
            totals["night_since_launch"] += post and night
            totals["gmv"] += gmv
            totals["refund_amount"] += refund
            totals["net_gmv"] += gmv - refund
            if post and night:
                buyers.add(ev.customer_id)
    check(not orders, f"{len(orders)} missing delivered orders")
    check(totals["delivered"] > 0 and totals["refund_amount"] == sum(refunds.values()), "Refund mismatch")
    totals["assignees_without_night_orders"] = len(refs["experiment_assignment"]) - len(buyers)
    return dict(totals)


def verify(archive_path, run):
    folder = run / "cleaned"
    audit = {"files": {}}
    with ZipFile(archive_path) as archive:
        expected = {name + ".csv" for name in [*REFS, "orders"]}
        check({f.name for f in folder.glob("*.csv")} == expected, "Incorrect set of cleaned CSVs")
        check(sorted(f for f in archive.namelist() if f.lower().endswith(".csv")) == sorted(expected),
              "Incorrect set of source CSVs")
        refs = references(archive, folder, audit)
        orders, refunds = reconstruct(archive, audit)
    totals = reconcile(folder, refs, orders, refunds)
    reported = json.loads((run / "cleaning.json").read_text(encoding="utf-8"))
    if audit != reported:
        bad = [key for key in audit.keys() | reported.keys() if audit.get(key) != reported.get(key)]
        raise ValueError(f"Cleaning counts differ from independent audit: {bad}")
    return audit, totals


def evaluate(archive_path, run):
    from agents.report import save_report
    try:
        audit, totals = verify(archive_path, run)
    except Exception as exc:
        save_report(run, error=f"{type(exc).__name__}: {exc}")
        raise
    save_report(run, audit, totals)
    print(f"PASS. Reconciled all six CSVs and {totals['delivered']:,} delivered orders.")
    print((run / "quality_report.md").resolve())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    evaluate(args.archive, args.run)
