"""Rebuild the 16-week Zippto contribution statement from a verified v1.1 run.

Money is accumulated in 1/10,000 rupee units. Only presentation rounds to paise.
"""
import json
from pathlib import Path
import sqlite3
from zipfile import ZipFile

import pandas as pd


ROOT = Path(__file__).resolve().parent
ZIP = ROOT / "zippto_night_owl_v1.1.zip"
LAUNCH = pd.Timestamp("2026-09-28")
FIRST = LAUNCH - pd.Timedelta(weeks=8)
LAST = LAUNCH + pd.Timedelta(weeks=8) - pd.Timedelta(days=1)
SCALE = 10000


def calculate(run):
    folder = run / "cleaned"
    status = json.loads((run / "validation.json").read_text(encoding="utf-8"))
    if status["status"] != "PASS":
        raise ValueError("Run the independent CSV checker before analysis.")
    with ZipFile(ZIP) as z:
        costs = json.loads(z.read("cost_sheet.json"))
    rate = round(costs["gross_margin_on_goods"] * 100)
    pack = round(costs["packaging_cost_per_order"] * SCALE)
    fixed = round(costs["night_store_cost_per_store_per_night_inr"] * SCALE)
    stores = pd.read_csv(folder / "stores.csv")
    rider = pd.read_csv(folder / "cost_rider_by_hour.csv").set_index("hour").rider_cost_per_order
    orders = pd.read_csv(folder / "orders.csv", usecols=[
        "order_id", "created_at_ist", "store_id", "city", "gmv", "refund_amount",
        "discount", "delivery_fee", "hour_ist", "hour_band", "since_launch"])
    orders["date"] = pd.to_datetime(orders.created_at_ist.str[:10])
    assert orders.order_id.is_unique and len(orders) == status["totals"]["delivered"]
    assert orders.date.min() == FIRST and orders.date.max() == LAST
    assert (orders.since_launch == (orders.date >= LAUNCH)).all()
    assert (orders.hour_band.eq("night") == (orders.hour_ist < 4)).all()
    assert not ((~orders.since_launch) & (orders.hour_ist < 4)).any()
    orders["n"] = 1
    for col in ["gmv", "discount", "delivery_fee", "refund_amount"]:
        orders[col] = (orders[col] * 100).round().astype("int64") * 100
    orders["goods"] = ((orders.gmv - orders.discount) // 100) * rate
    orders["rider"] = (orders.hour_ist.map(rider) * SCALE).round().astype("int64")
    orders["pack"] = pack
    keys = ["date", "city", "store_id", "hour_band"]
    columns = ["n", "gmv", "discount", "delivery_fee", "refund_amount", "goods", "rider", "pack"]
    daily = orders.groupby(keys, as_index=False)[columns].sum()
    # Build from the service calendar, so an empty store-night still incurs the full cost.
    calendar = stores.loc[stores.night_enabled, ["city", "store_id"]].merge(
        pd.DataFrame({"date": pd.date_range(LAUNCH, LAST)}), how="cross")
    calendar = calendar.assign(hour_band="night", fixed=fixed, store_nights=1)
    daily = daily.merge(calendar, how="outer", on=keys, validate="one_to_one")
    assert daily.loc[daily.hour_band == "night", "fixed"].notna().all()
    columns += ["fixed", "store_nights"]
    daily[columns] = daily[columns].fillna(0).astype("int64")
    daily["week"] = 1 + (daily.date - FIRST).dt.days // 7
    daily["phase"] = (daily.week > 8).map({True: "after", False: "before"})
    daily["net_gmv"] = daily.gmv - daily.refund_amount
    daily["revenue"] = daily.goods + daily.delivery_fee
    daily["variable"] = daily.revenue - daily.rider - daily.pack
    daily["cm"] = daily.variable - daily.fixed
    daily["sensitivity"] = daily.cm - (daily.refund_amount // 100) * rate
    columns += ["net_gmv", "revenue", "variable", "cm", "sensitivity"]
    assert daily.store_nights.sum() == len(calendar)
    assert daily.n.sum() == len(orders)
    assert daily.net_gmv.sum() == round(float(status["totals"]["net_gmv"]) * SCALE)
    independent_check(daily)
    data = daily.groupby(["week", "phase", "city", "hour_band"], as_index=False)[columns].sum()
    for col in columns:
        if col not in {"n", "store_nights"}:
            data[col] = data[col] / SCALE
    return data, columns, int((daily.n == 0).sum())


def independent_check(daily):
    """Reconcile all city, week and service band totals using raw ZIP rows and SQLite."""
    with ZipFile(ZIP) as z, sqlite3.connect(":memory:") as db:
        for file in ["orders", "stores", "cost_rider_by_hour"]:
            frame = pd.read_csv(z.open(file + ".csv"))
            frame.to_sql(file, db, index=False, chunksize=15000)
        # The independent CSV audit has already established equivalence of normalized copies.
        sql = """
        WITH events AS (
          SELECT order_id, store_id, status, is_test,
                 CASE WHEN source_system='legacy_pos' THEN datetime(created_at,'+330 minutes')
                      ELSE datetime(created_at) END AS local_time,
                 round(gmv*100) AS gross, round(discount*100) AS promo, round(delivery_fee*100) AS fee
          FROM orders WHERE rowid IN (SELECT min(rowid) FROM orders GROUP BY order_id)
        ), base AS (
          SELECT CAST((julianday(date(local_time))-julianday('2026-08-03'))/7 AS INT)+1 AS week,
                 city, CASE WHEN hour<4 THEN 'night' ELSE 'day' END AS hour_band,
                 gross, promo, fee, rider_cost_per_order
          FROM events JOIN stores USING(store_id)
          JOIN cost_rider_by_hour ON hour = CAST(strftime('%H', local_time) AS INT)
          WHERE status='DELIVERED' AND is_test=0
        )
        SELECT week, city, hour_band, count(*) AS n,
               sum(gross)*100 AS gmv, sum(promo)*100 AS discount, sum(fee)*100 AS delivery_fee,
               sum((gross-promo)*22 + fee*100 - (rider_cost_per_order+7)*10000)
               - CASE WHEN hour_band='night' THEN 7*2300*10000*(
                 SELECT count(*) FROM stores WHERE night_enabled=1 AND stores.city=base.city)
                 ELSE 0 END AS cm
        FROM base GROUP BY 1,2,3
        """
        keys = ["week", "city", "hour_band"]
        other = pd.read_sql_query(sql, db).set_index(keys).sort_index().astype("int64")
    main = daily.groupby(keys)[list(other.columns)].sum().sort_index()
    pd.testing.assert_frame_equal(main, other, check_exact=True)
    print(f"SQLite and calendar model agree across {len(main)} week/city/band combinations.")


if __name__ == "__main__":
    import sys
    data, fields, idle = calculate(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "runs/check1")
    print("Idle store-nights:", idle)
    print(data.groupby(["phase", "hour_band"])[fields].sum().T.to_string())
    print(data.groupby("phase")[fields].sum().T.to_string())
    print(data[data.hour_band == "night"].groupby("city")[fields].sum().T.to_string())
