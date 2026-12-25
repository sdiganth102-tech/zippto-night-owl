"""Run after the two CSV agents. Only publish aggregates, never user keys."""
from pathlib import Path
from zipfile import ZipFile
import sys
import json
import re
import numpy as np
import pandas as pd
from scipy import stats

ROOT = Path(__file__).resolve().parent
out = ROOT / "results"
out.mkdir(exist_ok=True)
public = ROOT / "docs"
public.mkdir(exist_ok=True)
run = Path(sys.argv[1]) if len(sys.argv)>1 else ROOT / "runs/check1"
assert json.loads((run/"validation.json").read_text())["status"]=="PASS"
read = lambda name: pd.read_csv(run/"cleaned"/(name+".csv"))
o, a, cust, stores, prices = map(read, ["orders","experiment_assignment","customers","stores","cost_rider_by_hour"])
with ZipFile(ROOT/"zippto_night_owl_v1.1.zip") as z:
    price = json.loads(z.read("cost_sheet.json"))
u = a.merge(cust, on="customer_id",validate="one_to_one").set_index("customer_id")
assert len(u)==len(cust)==len(a)==42000 and (u.assigned_at=="2026-09-28").all()
assert (o.customer_id.map(u.experiment_group)==o.experiment_group).all()
o["date"]=pd.to_datetime(o.created_at_ist.str[:10])
o["week"]=(o.date-pd.Timestamp("2026-08-03")).dt.days//7+1
o["variable"]=(o.gmv-o.discount)*price["gross_margin_on_goods"]+o.delivery_fee-price["packaging_cost_per_order"]-o.hour_ist.map(prices.set_index("hour").rider_cost_per_order)
o["fixed"]=0.
isnight=o.hour_band.eq("night")
count=o[isnight].groupby(["store_id","date"]).order_id.transform("size")
cost=price["night_store_cost_per_store_per_night_inr"]
o.loc[isnight,"fixed"]=cost/count
# Allocation across actual deliveries agrees with the complete calendar for this release.
# A future release with idle nights must explicitly account for them before exporting.
assert np.isclose(o.fixed.sum(),stores.night_enabled.sum()*56*cost)
o["cm"]=o.variable-o.fixed
n=o[isnight].copy()
treat=u.experiment_group.eq("free_delivery")
assert (n.delivery_fee==n.experiment_group.map({"free_delivery":0,"control":25})).all()
assert (o.loc[~isnight,"delivery_fee"]==15).all()
def sumuser(df,col="order_id"):
    group=df.groupby("customer_id")[col]
    return (group.size() if col=="order_id" else group.sum()).reindex(u.index,fill_value=0).astype(float)
u["pre"]=sumuser(o[~o.since_launch])
u["pre_spend"]=sumuser(o[~o.since_launch],"gmv")
u["days"]=(pd.Timestamp("2026-09-28")-pd.to_datetime(u.signup_date)).dt.days
u["post"]=sumuser(o[o.since_launch&~isnight])
u["n"]=sumuser(n)
u["buyer"]=u.n.gt(0).astype(float)
u["delta"]=u.post-u.pre
u["vc"]=sumuser(n,"variable")
u["gmv"]=sumuser(n,"gmv")
u["cm"]=sumuser(n,"cm")
u["allvc"]=sumuser(o[o.since_launch],"variable")
def effect(x, mask=treat, denom=None, log=False):
    # Independent randomized units are users. For ratios use the influence function
    # on per-user numerator/denominator totals, preserving repeated purchases.
    def arm(m):
        z=x[m].astype(float)
        if denom is None:
            mean, resid=z.mean(),z-z.mean()
        else:
            w=denom[m]
            mean=z.sum()/w.sum()
            resid=(z-mean*w)/w.mean()
        if log:
            resid=resid/mean
        return mean,resid.var(ddof=1)/len(z)
    c,vc=arm(~mask)
    t,vt=arm(mask)
    diff=np.log(t/c) if log else t-c
    se=np.sqrt(vc+vt)
    lo,hi=diff-1.959964*se,diff+1.959964*se
    p=2*stats.norm.sf(abs(diff/se))
    if log:
        diff,lo,hi=np.expm1([diff,lo,hi])*100
    return dict(control=c,free=t,diff=diff,low=lo,high=hi,p=p)

balance={}
for key,x in {"pre_orders":u.pre,"pre_active":u.pre.gt(0).astype(float),"pre_gmv":u.pre_spend,
              "tenure_days":u.days,**pd.get_dummies(u.city,dtype=float).to_dict(orient="series")}.items():
    balance[key]=effect(x)
    balance[key]["smd"]=balance[key]["diff"]/np.sqrt((x[treat].var()+x[~treat].var())/2)
srm=stats.chisquare([treat.sum(),(~treat).sum()]).pvalue
city_p=stats.chi2_contingency(pd.crosstab(treat,u.city)).pvalue
print("SRM p",srm,"city p",city_p)
res={"conversion_pp":effect(u.buyer*100),"orders_user":effect(u.n),"lift_pct":effect(u.n,log=True),
     "orders_buyer":effect(u.n,denom=u.buyer),"aov":effect(u.gmv,denom=u.n),
     "variable_user":effect(u.vc),"variable_order":effect(u.vc,denom=u.n),
     "allocated_user":effect(u.cm),"allocated_order":effect(u.cm,denom=u.n),
     "all_hours_variable_user":effect(u.allvc),"day_orders":effect(u.post),
     "day_change":effect(u.delta)}
# Paired weekly contrasts use each assignee's complete count vector.
week=n.groupby(["customer_id","week"]).size().unstack(fill_value=0).reindex(u.index,fill_value=0)
weekly={w:effect(week[w]) for w in week}
early,late=week.iloc[:,:4].mean(axis=1),week.iloc[:,4:].mean(axis=1)
res.update(first_four=effect(early),last_four=effect(late),decay=effect(late-early))
# Fully interacted adjustment with centered pre-treatment variables and HC1
# sandwich uncertainty. The treatment coefficient estimates the average effect.
def adjusted(y):
    cov=pd.concat([u[["pre","pre_spend","days"]],u.pre.gt(0).rename("active"),
                   pd.get_dummies(u.city,drop_first=True)],axis=1).astype(float)
    centered=((cov-cov.mean())/cov.std()).to_numpy()
    X=np.column_stack([np.ones(len(u)),treat,centered,centered*treat.to_numpy()[:,None]])
    b=np.linalg.lstsq(X,y,rcond=None)[0]
    influence=(X@np.linalg.inv(X.T@X)[:,1])*(y-X@b)
    se=np.sqrt(np.square(influence).sum()*len(u)/(len(u)-X.shape[1]))
    return dict(diff=b[1],low=b[1]-1.959964*se,high=b[1]+1.959964*se,p=2*stats.norm.sf(abs(b[1]/se)))
adj=pd.DataFrame({k:adjusted(y) for k,y in {"orders_user":u.n,"conversion_pp":100*u.buyer,
        "variable_user":u.vc,"all_hours_variable_user":u.allvc}.items()}).T
print(adj)
adj.to_csv(out/"adjusted.csv",index_label="metric")
habit={"pre_day":effect(u.pre,u.buyer.eq(1)),"post_day":effect(u.post,u.buyer.eq(1)),
       "day_change":effect(u.delta,u.buyer.eq(1))}
for item in habit.values():
    item["no_night_orders"]=item.pop("control")
    item["night_buyers"]=item.pop("free")
# Forecast model selection using only available history at each rolling origin.
series=week.sum().to_numpy(dtype=float)
models={"last":lambda y:y[-1],"mean3":lambda y:y[-3:].mean(),"mean4":lambda y:y[-4:].mean(),
        "exp_0.5":lambda y:pd.Series(y).ewm(alpha=.5,adjust=False).mean().iloc[-1]}
mae={k:np.mean([abs(fn(series[:i])-series[i]) for i in range(4,8)]) for k,fn in models.items()}
winner=min(mae,key=mae.get)
point=float(models[winner](series))
# Descriptive scenarios use observed weekly extremes, not a probability interval.
forecast=[dict(start=str(x.date()),end=str((x+pd.Timedelta(days=6)).date()),orders=round(point),
               low_scenario=int(series.min()),high_scenario=int(series.max()))
          for x in pd.date_range("2026-11-23",periods=4,freq="7D")]
print("Forecast",mae,winner,point,forecast)
for label,table in [("balance",balance),("effects",res),("weekly",weekly),("day_cohorts",habit)]:
    df=pd.DataFrame(table).T
    print(label,df.to_string())
    df.to_csv(out/(label+".csv"),index_label="metric")
pd.DataFrame(forecast).to_csv(out/"forecast.csv",index=False)
checks={"srm_p":srm,"city_p":city_p,"control_n":int((~treat).sum()),"free_n":int(treat.sum()),
        "control_buyers":int(u.buyer[~treat].sum()),"free_buyers":int(u.buyer[treat].sum()),
        "mae":mae,"model":winner,"forecast_total":round(4*point)}
(out/"diagnostics.json").write_text(json.dumps(checks,indent=2))
quality=(run/"quality_report.md").read_text(encoding="utf-8")
(out/"quality.md").write_text(re.sub(r'\[([a-z_]+\.csv)\]\(cleaned/[^)]+\)',r'\1',quality),encoding="utf-8")
# Produce all supported filter combinations independently. Unique buyers and
# repeat buyers must be recomputed, never summed across weeks, stores or bands.
cube={}
def roll(df,keys,level):
    g=df.groupby(keys,observed=True,sort=False)
    tab=g.agg(orders=("order_id","size"),gmv=("gmv","sum"),cm=("cm","sum"),on_time=("on_time","sum"),
              refund=("refund_amount","sum"),variable=("variable","sum"),fixed=("fixed","sum"))
    buyer=df.groupby(keys+["customer_id"],observed=True,sort=False).size()
    tab["buyers"]=buyer.groupby(level=list(range(len(keys)))).size()
    tab["repeat"]=buyer.gt(1).groupby(level=list(range(len(keys)))).sum()
    for idx,row in zip(tab.index,tab.itertuples(index=False)):
        d=dict(zip(keys,idx if isinstance(idx,tuple) else [idx]))
        code="|".join(map(str,[d.get("store_id",d.get("city","All")),d[level],
                  d.get("hour_band","all"),d.get("experiment_group","both")]))
        cube[code]=[int(row.orders),round(row.gmv,2),round(row.cm,6),int(row.on_time),
                    int(row.buyers),int(row.repeat),round(row.refund,2),round(row.variable,6),round(row.fixed,6)]
o["period"]=o.since_launch.map({True:"post",False:"pre"})
o["full"]="full"
for group in ([],["experiment_group"]):
    for band in ([],["hour_band"]):
        for place in ([],["city"],["store_id"]):
            for lv in ("week","period","full"):
                roll(o,[lv]+place+band+group,lv)
assert cube["All|post|night|both"][0]==29343 and cube["All|post|night|both"][5]==7687
assert cube["All|full|all|both"][0]==316981
assert min(v[4] for v in cube.values())>5
print("Aggregate cells",len(cube),"smallest buyer count",min(v[4] for v in cube.values()))
summary=o.groupby(["week","city","hour_band"]).agg(orders=("gmv","size"),gmv=("gmv","sum"),
    net_gmv=("net_gmv","sum"),contribution=("cm","sum"),on_time=("on_time","sum"))
summary.round(4).to_csv(out/"city_week.csv")
# Experiment 4.1 uses full IST days on each side of the first night purchase.
first_night=n.groupby("customer_id").date.min()
early=first_night[first_night < pd.Timestamp("2026-10-26")]
relative=(o.date-o.customer_id.map(early)).dt.days
def buyer_window(lo,hi):
    rows=o[relative.between(lo,hi)]
    return dict(orders=len(rows)/len(early), day=rows.hour_band.eq("day").sum()/len(early),
                gmv=rows.gmv.sum()/len(early))

subsequent=relative.between(1,28)
def return_rate(mask):
    return 100*o.loc[mask,"customer_id"].nunique()/len(early)

cohort=dict(count=len(early), before=buyer_window(-28,-1), after=buyer_window(1,28),
            returned=return_rate(subsequent), nightReturned=return_rate(subsequent & isnight))
# Experiment 4.2 keeps all assigned customers, including those with no deliveries.
followups=dict(cohort=cohort, night=dict(repeat=effect(100*u.n.ge(2))),
               all=dict(spend=effect(sumuser(o[o.since_launch],"gmv"))))
# Four-week outlook needs discounts separately from the existing contribution aggregates.
latest = o[o.week.between(13,16)]
outlook_basis = {"goodsRate":price["gross_margin_on_goods"],
                 "discounts":latest.groupby("hour_band").discount.sum().round(2).to_dict()}
payload={"cube":cube,"stores":stores.groupby("city").store_id.apply(list).to_dict(),
         "outlookBasis":outlook_basis,
         "followups":followups,
         "effects":res,"weeks":weekly,"forecast":forecast,"cohorts":habit,"checks":checks}
(public/"metrics.json").write_text(json.dumps(payload,separators=(",",":"),allow_nan=False),encoding="utf-8")

