"""Night coverage and pricing sensitivities. Uses only published aggregates.
Run python night_outlook.py to regenerate the report's scenario ledger.
"""
import json
import math
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
PAYLOAD = json.loads((ROOT / "docs/metrics.json").read_text(encoding="utf-8"))
START = date(2026,11,23)
SHIFT, FEE = 2300, 25
CONTROL = PAYLOAD["effects"]["orders_user"]
RETAIN = CONTROL["control"]/CONTROL["free"]


def cell(place="All", period="post", group="both"):
    return PAYLOAD["cube"][f"{place}|{period}|night|{group}"]


def lightest(city):
    eligible = [s for s in PAYLOAD["stores"][city] if f"{s}|post|night|both" in PAYLOAD["cube"]]
    return sorted(eligible, key=lambda s: cell(s)[0])[:2]


# Illustrative sites only. Geographic overlap and spare capacity are unknown.
TARGETS = [s for pair in zip(lightest("Gurugram"), lightest("Hyderabad")) for s in pair]
N = cell()[0]
PRIOR = cell()[2]
VOL = cell(period=16)[0]
FREE = cell(group="free_delivery")[0]/N
BASE = cell()[7]/N - FEE*(1-FREE)
THRESHOLD = BASE/(BASE+FEE)
assert N==29343 and VOL==3538 and cell()[8]==16*56*SHIFT


def inputs(period):
    n, *rest = cell(period=period)
    free = cell(period=period,group="free_delivery")[0]/n
    base = cell(period=period)[7]/n-FEE*(1-free)
    shares = {k:sum(cell(s,period)[0] for s in TARGETS[:k])/n for k in [0,2,4]}
    return n,free,base,shares


SOURCE = {w:inputs(w) for w in ["post",*range(9,17)]}


def project(cut=.10, growth=0, schedule="16", transfer=.80, save=.75, extra=5,
            retain=RETAIN, efficiency=0, period="post", fade=52, interval=1, count=52):
    """The fee change occurs first. Apply coverage loss to the remaining orders only.
    Growth is potential weekly demand growth before both interventions.
    The fixed-shift efficiency option is separate from the site consolidation option.
    """
    if schedule not in ("16","14","12","staged") or (schedule!="16" and efficiency):
        raise ValueError("Invalid or overlapping cost policies")
    assert all(0<=p<=1 for p in (cut,transfer,save,retain,efficiency))
    n,free,base,shares=SOURCE[period]
    initial=VOL if period=="post" else n
    balance=0
    rows=[]
    for w in range(1,count+1):
        k=(2 if w<=4 else 4) if schedule=="staged" else 16-int(schedule)
        potential=initial*(1+growth)**min(w,fade)
        still_free=free*(1-cut)**(w//interval)
        switched=(free-still_free)*retain
        fee_loss=potential*(free-still_free)*(1-retain)
        pay=potential*(1-free+switched)
        waived=potential*still_free
        exposed=(waived+pay)*shares[k]
        transferred=exposed*transfer
        coverage_loss=exposed-transferred
        factor=1-shares[k]*(1-transfer)
        paid,unpaid=pay*factor,waived*factor
        orders=paid+unpaid
        active_cost=7*SHIFT*(16-k)*(1-efficiency)
        stranded=7*SHIFT*k*(1-save)
        store_cost=active_cost+stranded
        routing=transferred*extra
        variable=orders*base+paid*FEE-routing
        cm=variable-store_cost
        balance+=cm
        assert math.isclose(orders+fee_loss+coverage_loss,potential)
        # Independent bridge from unchanged demand and costs to the scenario.
        status=potential*(base+FEE*(1-free))-16*7*SHIFT
        pricing=potential*switched*FEE-fee_loss*base
        coverage=16*7*SHIFT-store_cost-routing-coverage_loss*(base+pay*FEE/(pay+waived))
        assert math.isclose(cm,status+pricing+coverage,abs_tol=1e-6)
        rows.append(dict(week=w,week_start=(START+timedelta(weeks=w-1)).isoformat(),
                        active_stores=16-k,potential=potential,fee_loss=fee_loss,coverage_loss=coverage_loss,
                        transferred=transferred,orders=orders,free=unpaid,paid=paid,fee_income=paid*FEE,
                        variable=variable,routing=routing,store_cost=store_cost,stranded=stranded,
                        status_quo=status,pricing_gain=pricing,coverage_gain=coverage,
                        weekly_cm=cm,total_cm=balance,including_history=balance+PRIOR,
                        target_orders=math.ceil(store_cost*orders/variable)))
    return pd.DataFrame(rows).set_index("week")


def first(df,col="weekly_cm"):
    weeks=df.index[df[col]>=0]
    return int(weeks[0]) if len(weeks) else None


def threshold(metric, growth=False):
    """Bisection for an increasing margin function, e.g. required weekly growth."""
    lo,hi=(-.05,.10) if growth else (0.,1.)
    if metric(hi)<0:
        return None
    if metric(lo)>=0:
        return lo
    for _ in range(38):
        mid=(lo+hi)/2
        if metric(mid)<0:
            lo=mid
        else:
            hi=mid
    return hi


OPTIONS = {
    "unchanged":dict(cut=0), "cut8":dict(cut=.08), "cut10":{},
    "cut10_every4":dict(interval=4), "end_waivers":dict(cut=1),
    "cut10_cost10":dict(efficiency=.10), "cut10_cost20":dict(efficiency=.20),
    "cut10_14":dict(schedule="14"), "cut10_12":dict(schedule="12"),
    "staged_no_cut":dict(schedule="staged",cut=0),
    "staged8":dict(schedule="staged",cut=.08), "staged10":dict(schedule="staged"),
    "staged_end":dict(schedule="staged",cut=1),
    "immediate_full_saving":dict(schedule="12",cut=1,save=1),
    "staged_end_full_saving":dict(schedule="staged",cut=1,save=1),
    "staged_low_switch":dict(schedule="staged",retain=1/(1+PAYLOAD["effects"]["lift_pct"]["high"]/100)),
    "staged_high_switch":dict(schedule="staged",retain=1/(1+PAYLOAD["effects"]["lift_pct"]["low"]/100)),
    "staged_full_saving":dict(schedule="staged",save=1),
    "staged_half_saving":dict(schedule="staged",save=.5),
    "staged_half_retention":dict(schedule="staged",retain=.5),
    "staged_no_transfer":dict(schedule="staged",transfer=0),
    "staged_fade":dict(schedule="staged",fade=8),
}
GROWTH = [-.015,0,.005,.01,.02]
RATES = range(6,16)
for rate in RATES:
    OPTIONS[f"cut{rate}"] = dict(cut=rate/100)
    OPTIONS[f"staged{rate}"] = dict(cut=rate/100, schedule="staged")


def operating_cases(paths):
    """Reprice all 112 weekly shifts without closing stores. Keep service unchanged."""
    results=[]
    for rate in [0,*RATES]:
        for g in GROWTH:
            p=paths[f"cut{rate}" if rate else "unchanged",g]
            for cost in [2300,2100,2000,1800,1700]:
                for saving in [0,4]:
                    gains=112*(SHIFT-cost)+saving*p.orders
                    net=p.weekly_cm+gains
                    total=net.cumsum()
                    def crossing(series):
                        positive=series.index[series>=0]
                        return int(positive[0]) if len(positive) else None
                    results.append(dict(cut_pct=rate,growth_pct=100*g,shift_inr=cost,
                        saving_per_order_inr=saving,orders_13w=p.orders.loc[:13].sum(),
                        orders_26w=p.orders.loc[:26].sum(),cm_13w=total[13],cm_26w=total[26],
                        weekly_break_even=crossing(net),forecast_recovered=crossing(total),
                        full_recovery=crossing(total+PRIOR)))
    return pd.DataFrame(results)


def build():
    out=ROOT/"results"
    out.mkdir(exist_ok=True)
    paths={(key,g):project(**args,growth=g) for key,args in OPTIONS.items() for g in GROWTH}
    operating_cases(paths).round(6).to_csv(out/"operating_cases.csv",index=False)
    ledger=pd.concat(paths,names=["policy","growth","week"]).reset_index()
    ledger.round(6).to_csv(out/"outlook_weekly.csv",index=False)
    summary=[]
    for (key,g),p in paths.items():
        summary.append(dict(policy=key,growth=g,**OPTIONS[key],
            **{f"cm_{t}w":p.loc[t,"total_cm"] for t in [4,13,26]},
            week26_cm=p.loc[26,"weekly_cm"],week26_orders=p.loc[26,"orders"],
            weekly_break_even=first(p),future_balance_recovered=first(p,"total_cm"),
            historical_loss_recovered=first(p,"including_history")))
    summaries=pd.DataFrame(summary).fillna(dict(schedule="16",cut=.1,save=.75,transfer=.8,
                retain=RETAIN,efficiency=0,interval=1,fade=52))
    summaries.round(6).to_csv(out/"outlook_cases.csv",index=False)
    # Replay each realized week once under the week-26 fee policy. No frequency weights.
    replays=[]
    for key in ["unchanged","cut10","cut10_14","staged10","staged_full_saving"]:
        for w in range(9,17):
            sim=project(**OPTIONS[key],period=w,count=26)
            replays.append(dict(policy=key,source_week=w,observed_orders=cell(period=w)[0],
                         observed_cm=cell(period=w)[2],week26_policy_cm=sim.loc[26,"weekly_cm"]))
    replay=pd.DataFrame(replays)
    replay.round(5).to_csv(out/"outlook_replay.csv",index=False)
    return paths,replay


if __name__=="__main__":
    paths,replay=build()
    print("Targets, retention and hurdle",TARGETS,RETAIN,THRESHOLD)
    print(replay.pivot(index="source_week",columns="policy",values="week26_policy_cm").round(1))
    for (policy,g),p in paths.items():
        if g==0 or policy in {"unchanged","staged10","staged_full_saving","staged_fade","cut10"}:
            print(policy,g,*(round(p.loc[t,"total_cm"]/1e5,2) for t in [4,13,26]),
                  *[first(p,c) for c in ["weekly_cm","total_cm","including_history"]],
                  round(p.loc[26,"weekly_cm"]),round(p.loc[26,"orders"]))
