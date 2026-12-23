"""Agent 1. Clean a Zippto v1.1 ZIP into a new run directory."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile

import pandas as pd


KEYS = {
    "stores": "store_id", "customers": "customer_id", "riders": "rider_id",
    "experiment_assignment": "customer_id", "cost_rider_by_hour": "hour",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(archive, name):
    with archive.open(name + ".csv") as stream:
        return pd.read_csv(stream, keep_default_na=False, dtype=str)


def clean(archive_path, run):
    target = run / "cleaned"
    target.mkdir(parents=True, exist_ok=False)
    files = {}
    refs = {}
    with ZipFile(archive_path) as archive:
        csvs = [p for p in archive.namelist() if p.lower().endswith(".csv")]
        expected = [name + ".csv" for name in [*KEYS, "orders"]]
        require(sorted(csvs) == sorted(expected), f"Unexpected v1.1 CSV inventory: {csvs}")
        for name, key in KEYS.items():
            frame = read(archive, name)
            before = len(frame)
            frame = frame.apply(lambda col: col.str.strip()).drop_duplicates()
            require(frame[key].is_unique, f"{name}: conflicting {key} values")
            require(not frame.eq("").any().any(), f"{name}: missing required value")
            frame.to_csv(target / (name + ".csv"), index=False, lineterminator="\n")
            files[name] = [before, len(frame)]
            refs[name] = frame.set_index(key)
        raw = read(archive, "orders")

    audit = {"files": files, "raw_orders": len(raw), "exact_copies": int(raw.duplicated().sum())}
    require(raw.status.isin(["DELIVERED", "CANCELLED", "REFUNDED"]).all(), "Unknown order status")
    require(raw.is_test.isin(["True", "False"]).all(), "Invalid test flag")
    require(raw.order_id.ne("").all(), "Order without an ID")
    audit["raw_tests"] = int(raw.is_test.eq("True").sum())
    audit["raw_refunds"] = int(raw.status.eq("REFUNDED").sum())
    audit["raw_cancelled"] = int(raw.status.eq("CANCELLED").sum())
    audit["blank_promos"] = int(raw.promo_code.eq("").sum())
    audit["blank_delivery_times"] = int(raw.delivered_minutes.eq("").sum())

    # The store dimension is the authority for city. Agent 2 checks the aliases independently.
    city = raw.store_id.map(refs["stores"].city)
    require(city.notna().all(), "Order references an unknown store")
    audit["city_edits"] = int(raw.city.ne(city).sum())
    audit["raw_cities"] = int(raw.city.nunique())
    raw["city"] = city
    utc = raw.created_at.str.endswith("Z")
    require((raw.source_system == utc.map({True: "legacy_pos", False: "app"})).all(),
            "Source and time zone disagree")
    local = pd.to_datetime(raw.created_at.str.rstrip("Z").str.replace("T", " ", regex=False),
                           format="%Y-%m-%d %H:%M:%S")
    ist = local + pd.to_timedelta(utc.astype(int) * 330, unit="m")
    audit["utc"] = int(utc.sum())
    audit["date_changes"] = int((local.dt.day != ist.dt.day).sum())
    audit["band_changes"] = int(((local.dt.hour < 4) != (ist.dt.hour < 4)).sum())
    raw["created_at_ist"] = ist
    events = raw.drop(columns=["created_at", "source_system"]).drop_duplicates()
    require(events.order_id.is_unique, "Conflicting copies remain after normalizing city and time")
    audit["duplicates"] = len(raw) - len(events)
    audit["tests"] = int(events.is_test.eq("True").sum())
    events = events.loc[events.is_test == "False"].copy()
    audit["cancelled"] = int(events.status.eq("CANCELLED").sum())

    # Keep monetary arithmetic in integer paise through the refund join.
    for field in ["gmv", "discount", "delivery_fee"]:
        require(events[field].str.fullmatch(r"-?\d+(?:\.\d{1,2})?").all(), f"Invalid {field}")
        events[field] = (pd.to_numeric(events[field]) * 100).round().astype("int64")
    orders = events.loc[events.status == "DELIVERED"].copy()
    refunds = events.loc[events.status == "REFUNDED"].copy()
    require((refunds.order_id.str.endswith("-R") & (refunds.gmv < 0)).all(), "Invalid refund")
    refunds["original_id"] = refunds.order_id.str[:-2]
    linked = refunds.merge(orders, left_on="original_id", right_on="order_id",
                           how="left", validate="one_to_one", suffixes=("_refund", "_order"))
    for field in ["customer_id", "store_id"]:
        require(linked[field + "_refund"].eq(linked[field + "_order"]).all(),
                f"Orphan refund or mismatched {field}")
    require((linked.created_at_ist_refund >= linked.created_at_ist_order).all(), "Refund before order")
    audit["refunds"] = len(refunds)
    orders["refund_amount"] = orders.order_id.map(-refunds.set_index("original_id").gmv).fillna(0).astype("int64")
    orders["net_gmv"] = orders.gmv - orders.refund_amount
    require(orders.net_gmv.ge(0).all(), "Refund exceeds GMV")
    for field in ["gmv", "discount", "delivery_fee", "refund_amount", "net_gmv"]:
        orders[field] = orders[field] / 100
    for field in ["delivered_minutes", "promised_minutes"]:
        numbers = pd.to_numeric(orders[field])
        require((numbers.gt(0) & numbers.mod(1).eq(0)).all(), f"Invalid {field}")
        orders[field] = numbers.astype(int)
    orders["on_time"] = orders.delivered_minutes <= orders.promised_minutes
    orders["hour_ist"] = orders.created_at_ist.dt.hour
    orders["hour_band"] = orders.hour_ist.lt(4).map({True: "night", False: "day"})
    orders["since_launch"] = orders.created_at_ist >= pd.Timestamp("2026-09-28")
    orders["experiment_group"] = orders.customer_id.map(refs["experiment_assignment"].experiment_group)
    require(orders.experiment_group.notna().all(), "Unassigned customer")
    # Explicit offset avoids ambiguity when importing this CSV into another system.
    orders["created_at_ist"] = orders.created_at_ist.dt.strftime("%Y-%m-%dT%H:%M:%S") + "+05:30"
    orders.to_csv(target / "orders.csv", index=False, float_format="%.2f", lineterminator="\n")
    files["orders"] = [len(raw), len(orders)]
    (run / "cleaning.json").write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(f"Cleaner wrote {len(orders):,} deliveries and {len(KEYS)} reference files.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    clean(args.archive, args.run)
