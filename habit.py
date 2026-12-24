"""Compare fixed cohorts around launch and around the buyer's first night order."""
from pathlib import Path
import json
import sys

import pandas as pd

ROOT = Path(__file__).resolve().parent
LAUNCH = pd.Timestamp("2026-09-28")
END = LAUNCH + pd.Timedelta(days=55)
START = LAUNCH - pd.Timedelta(days=56)


def describe(frame, ids, periods):
    """Keep non-ordering buyers in every denominator."""
    counts = frame.groupby(["customer_id", "period"]).size().unstack(fill_value=0)
    counts = counts.reindex(index=ids, columns=periods, fill_value=0)
    night = frame[frame.night].groupby(["customer_id", "period"]).size().unstack(fill_value=0)
    night = night.reindex(index=ids, columns=periods, fill_value=0)
    days = frame.drop_duplicates(["customer_id", "date"]).groupby("period").size()
    rows = []
    for w in periods:
        orders = int(counts[w].sum())
        active = int(counts[w].gt(0).sum())
        rows.append(dict(week=w, customers=len(ids), active=active, active_pct=100*active/len(ids),
                         orders=orders, day=orders-int(night[w].sum()), night=int(night[w].sum()),
                         night_buyers=int(night[w].gt(0).sum()), per_customer=orders/len(ids),
                         ordering_days_per_customer=int(days.get(w, 0))/len(ids)))
    def half(cols):
        orders = counts[cols]
        nights = night[cols]
        n = len(ids) * len(cols)
        return dict(frequency=orders.to_numpy().sum().item()/n,
                    daytime=(orders-nights).to_numpy().sum().item()/n,
                    active_pct=100*orders.gt(0).to_numpy().sum().item()/n,
                    active_weeks=orders.gt(0).sum(axis=1).mean(),
                    every_week=int(orders.gt(0).all(axis=1).sum()),
                    any_order=int(orders.sum(axis=1).gt(0).sum()),
                    any_night=int(nights.sum(axis=1).gt(0).sum()),
                    every_night_week=int(nights.gt(0).all(axis=1).sum()),
                    two_night_weeks=int(nights.gt(0).sum(axis=1).ge(2).sum()))
    split = len(periods)//2
    return dict(customers=len(ids), rows=rows, before=half(periods[:split]), after=half(periods[split:]))


def study(o):
    o = o.copy()
    o["date"] = pd.to_datetime(o.created_at_ist.str[:10])
    assert o.date.min() == START and o.date.max() == END
    o["night"] = o.created_at_ist.str[11:13].astype(int).lt(4)
    assert (o.night == o.hour_band.eq("night")).all()
    first = o[o.night].groupby("customer_id").date.min()
    assert first.min() >= LAUNCH
    buyers = o[o.customer_id.isin(first.index)].copy()
    buyers["period"] = (buyers.date-START).dt.days//7 + 1
    calendar = describe(buyers, first.index, list(range(1,17)))
    # Sensitivity check among established buyers with at least one prior delivery.
    existing = buyers.loc[buyers.period <= 8, "customer_id"].unique()
    known = describe(buyers[buyers.customer_id.isin(existing)], existing, list(range(1,17)))
    calendar["existing"] = {key: known[key] for key in ("customers", "before", "after")}
    for r in calendar["rows"]:
        start = START + pd.Timedelta(days=7*(r["week"]-1))
        r.update(start=str(start.date()), end=str((start+pd.Timedelta(days=6)).date()))

    # All buyers have 28 prior days. Late adopters lack 28 subsequent days.
    eligible = first[first <= END - pd.Timedelta(days=28)]
    offset = (buyers.date-buyers.customer_id.map(eligible)).dt.days
    mask = offset.abs().between(1,28)
    matched = buyers[mask].copy()
    d = offset[mask].astype(int)
    matched["period"] = d.where(d < 0, d-1)//7
    matched.loc[d > 0, "period"] += 1
    event = describe(matched, eligible.index, [-4,-3,-2,-1,1,2,3,4])
    return dict(calendar=calendar, event=event)


def main(run):
    assert json.loads((run/"validation.json").read_text())["status"] == "PASS"
    orders = pd.read_csv(run/"cleaned/orders.csv", usecols=[
        "customer_id", "order_id", "created_at_ist", "hour_band", "status", "is_test"])
    assert orders.order_id.is_unique and orders.status.eq("DELIVERED").all() and not orders.is_test.any()
    result = study(orders)
    rows = [dict(window=key, **row) for key, group in result.items() for row in group["rows"]]
    pd.DataFrame(rows).to_csv(ROOT/"results/habit_weekly.csv", index=False, float_format="%.6f")
    payload = json.dumps(result, separators=(",", ":"), allow_nan=False)
    (ROOT/"docs/habit-data.js").write_text("const habitData="+payload+";\n", encoding="utf8")
    for key, group in result.items():
        print(key, group["customers"], group["before"], group["after"])
        print([(r["week"], r["orders"], round(r["per_customer"],3), round(r["active_pct"],1)) for r in group["rows"]])


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"runs/check1")
