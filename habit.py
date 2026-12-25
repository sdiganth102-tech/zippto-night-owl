"""Compare fixed cohorts around launch and around the buyer's first night order."""
from pathlib import Path
import json
import sys

import pandas as pd
from scipy import stats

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
        day = frame.loc[~frame.night & frame.period.isin(cols), "gmv"]
        day_paise = int((day*100).round().sum())
        assert len(day) == (orders-nights).to_numpy().sum()
        return dict(frequency=orders.to_numpy().sum().item()/n,
                    daytime=len(day)/n, day_orders=len(day),
                    day_aov=day_paise/100/len(day) if len(day) else None,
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


def randomized_results(orders, assignment):
    """Estimate free minus paid using one observation per assigned customer."""
    def counts(frame):
        return frame.groupby("customer_id").size().reindex(assignment.index, fill_value=0)

    post = orders[orders.period > 8]
    nights = post[post.night]
    totals = counts(nights)
    weeks = counts(nights.drop_duplicates(["customer_id", "period"]))
    first = nights.groupby("customer_id").date.transform("min")
    offset = (nights.date-first).dt.days
    early = nights[first.le(END-pd.Timedelta(days=28)) & offset.between(1,28)].copy()
    early["relative_week"] = (offset.loc[early.index]-1)//7
    returns = counts(early.drop_duplicates(["customer_id","relative_week"]))
    measures = {
        "any_night": totals.ge(1)*100,
        "repeat_night": totals.ge(2)*100,
        "multiple_weeks": weeks.ge(2)*100,
        "early_return": returns.ge(1)*100,
        "early_every_week": returns.eq(4)*100,
        "night_orders": totals,
        "beyond_first": (totals-1).clip(lower=0),
        "day_orders": counts(post[~post.night]),
        "all_orders": counts(post),
        "change_in_orders": counts(post)-counts(orders[orders.period <= 8])
    }
    effects = {}
    for name, metric in measures.items():
        free, paid = [metric[assignment.eq(group)] for group in ("free_delivery","control")]
        test = stats.ttest_ind(free, paid, equal_var=False)
        lo, hi = test.confidence_interval()
        effects[name] = dict(free=free.mean(), control=paid.mean(), difference=free.mean()-paid.mean(),
                             ci95_low=lo, ci95_high=hi, p=test.pvalue)
    return effects


def compare_groups(orders, assignment, result):
    assert assignment.index.is_unique and len(assignment) == 42000
    assert orders.customer_id.map(assignment).eq(orders.experiment_group).all()
    orders = orders.copy()
    orders["date"] = pd.to_datetime(orders.created_at_ist.str[:10])
    orders["period"] = (orders.date-START).dt.days//7 + 1
    orders["night"] = orders.hour_band.eq("night")
    night = orders[orders.night]
    prices = {"free_delivery": 0, "control": 25}
    assert night.delivery_fee.eq(night.experiment_group.map(prices)).all()
    arms = {}
    rows = []
    for name in prices:
        group = orders[orders.experiment_group.eq(name)]
        arm = study(group)
        ids = assignment.index[assignment.eq(name)]
        arm["assigned"] = describe(group, ids, list(range(1,17)))
        for key, cohort in arm.items():
            for row in cohort["rows"]:
                if key == "assigned":
                    monday = arm["calendar"]["rows"][row["week"]-1]
                    row.update(start=monday["start"], end=monday["end"])
                rows.append(dict(arm=name, window=key, **row,
                                 night_active_pct=100*row["night_buyers"]/row["customers"]))
        arms[name] = arm
    for key in ("calendar", "event"):
        for i, combined in enumerate(result[key]["rows"]):
            for col in ("customers", "active", "orders", "day", "night", "night_buyers"):
                assert sum(a[key]["rows"][i][col] for a in arms.values()) == combined[col]
    result["arms"] = arms
    result["effects"] = randomized_results(orders, assignment)
    pd.DataFrame(rows).to_csv(ROOT/"results/habit_by_fee.csv", index=False, float_format="%.6f")
    pd.DataFrame.from_dict(result["effects"], orient="index").to_csv(
        ROOT/"results/habit_effects.csv", index_label="measure")


def customer_followups(orders):
    """Aggregate first-night service outcomes and paired basket values, without user keys."""
    date = pd.to_datetime(orders.created_at_ist.str[:10])
    night = orders[orders.hour_band.eq("night")].sort_values(["created_at_ist", "order_id"])
    first = night.drop_duplicates("customer_id").set_index("customer_id")
    early = first[first.created_at_ist.str[:10] <= str((END-pd.Timedelta(days=28)).date())]
    offset = (date-orders.customer_id.map(pd.to_datetime(early.created_at_ist.str[:10]))).dt.days
    subsequent = offset[offset.between(1,28)].groupby(orders.customer_id)
    late = early.delivered_minutes.gt(early.promised_minutes)
    refund = early.refund_amount.gt(0)
    service = []
    for mask in (~late & ~refund, late & ~refund, ~late & refund, late & refund):
        ids = early.index[mask]
        next_day = subsequent.min().reindex(ids)
        service.append(dict(n=len(ids), orders=int(subsequent.size().reindex(ids, fill_value=0).sum()),
                            returned=[int(next_day.le(d).sum()) for d in (7,14,21,28)]))

    def basket(frame):
        paise = (frame.gmv*100).round().astype("int64")
        return paise.groupby(frame.customer_id).mean()/100
    paired = pd.DataFrame(dict(before=basket(orders[date < LAUNCH]),
                               after=basket(orders[date >= LAUNCH]), night=basket(night))).dropna()
    values = []
    for arm in ("free_delivery", "control"):
        group = paired[first.experiment_group.reindex(paired.index).eq(arm)]
        values.append(dict(n=len(group), up=int(group.after.gt(group.before).sum()),
                           down=int(group.after.lt(group.before).sum()), **group.mean().to_dict()))
    return dict(service=service, baskets=values)


def main(run):
    assert json.loads((run/"validation.json").read_text())["status"] == "PASS"
    orders = pd.read_csv(run/"cleaned/orders.csv", usecols=[
        "customer_id", "order_id", "created_at_ist", "hour_band", "status", "is_test",
        "delivery_fee", "experiment_group", "gmv", "refund_amount", "delivered_minutes", "promised_minutes"])
    assert orders.order_id.is_unique and orders.status.eq("DELIVERED").all() and not orders.is_test.any()
    result = study(orders)
    rows = [dict(window=key, **row) for key, group in result.items() for row in group["rows"]]
    pd.DataFrame(rows).to_csv(ROOT/"results/habit_weekly.csv", index=False, float_format="%.6f")
    assignments = pd.read_csv(run/"cleaned/experiment_assignment.csv").set_index("customer_id")
    assert assignments.assigned_at.eq(str(LAUNCH.date())).all()
    compare_groups(orders, assignments.experiment_group, result)
    result.update(customer_followups(orders))
    payload = json.dumps(result, separators=(",", ":"), allow_nan=False)
    (ROOT/"docs/habit-data.js").write_text("const habitData="+payload+";\n", encoding="utf8")
    for arm, group in result["arms"].items():
        print(arm, group["assigned"]["customers"], group["calendar"]["customers"], group["event"]["customers"])


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"runs/check1")
