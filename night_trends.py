"""Reproduce the five-day analysis from the independently checked Zippto v1.1 export."""
import csv
import json
import statistics
import math
import sys
from collections import defaultdict, Counter
from datetime import date, timedelta
from pathlib import Path

ROOT=Path(__file__).resolve().parent
RUN=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"runs/check1"
OUT=ROOT/"output"
OUT.mkdir(exist_ok=True)
launch=date(2026,9,28)
audit=json.loads((RUN/"validation.json").read_text(encoding="utf8"))
assert audit["status"]=="PASS"
by_day=defaultdict(list)
by_week=Counter()
ids=set()
with (RUN/"cleaned/orders.csv").open(encoding="utf8",newline="") as f:
    for r in csv.DictReader(f):
        assert r["status"]=="DELIVERED" and r["is_test"]=="False"
        assert r["order_id"] not in ids
        ids.add(r["order_id"])
        ts=r["created_at_ist"]
        assert ts.endswith("+05:30")
        d=(date.fromisoformat(ts[:10])-launch).days
        b="night" if int(ts[11:13])<4 else "day"
        assert -56<=d<56 and r["hour_band"]==b and (d>=0 or b=="day")
        assert (d>=0)==(r["since_launch"]=="True")
        value=int(r["gmv"].replace(".",""))
        assert len(r["gmv"].split(".")[1])==2
        by_day[d,b].append((r["customer_id"],value))
        by_week[d//7+9,r["city"],b,"orders"]+=1
        by_week[d//7+9,r["city"],b,"gmv"]+=value
assert len(ids)==audit["totals"]["delivered"]
with (ROOT/"results/city_week.csv").open(encoding="utf8") as f:
    verified=list(csv.DictReader(f))
assert len(verified)*2==len(by_week)==192
for r in verified:
    k=int(r["week"]),r["city"],r["hour_band"]
    assert by_week[k+("orders",)]==int(r["orders"])
    assert by_week[k+("gmv",)]==round(float(r["gmv"])*100)

def window(band,lo,hi):
    groups=("day","night") if band=="all" else (band,)
    return [pair for d in range(lo,hi) for b in groups for pair in by_day[d,b]]

def pct(x,old):
    return (x/old-1)*100

def summary(band,lo,hi):
    rows=window(band,lo,hi)
    vals=[v for _,v in rows]
    return dict(start=str(launch+timedelta(days=lo)),end=str(launch+timedelta(days=hi-1)),
                days=hi-lo,orders=len(rows),orders_daily=len(rows)/(hi-lo),buyers=len({u for u,_ in rows}),
                gmv=sum(vals)/100,aov=sum(vals)/len(rows)/100,median=statistics.median(vals)/100)

def paired(b1,a,b,b2,c,d):
    def users(band,left,right):
        users=defaultdict(list)
        for u,v in window(band,left,right):
            users[u].append(v)
        return {u:sum(v)/len(v)/100 for u,v in users.items()}
    first=users(b1,a,b)
    last=users(b2,c,d)
    common=sorted(first.keys() & last.keys())
    changes=[last[u]-first[u] for u in common]
    return dict(count=len(common),before=statistics.mean(first[u] for u in common),
                after=statistics.mean(last[u] for u in common),up=sum(v>0 for v in changes),
                delta=statistics.mean(changes))

data={}
for band in ["night","day","all","before"]:
    for length in [1,5,7,28,56]:
        values=[]
        for start in range(0,56,length):
            key,offset=("day",-56) if band=="before" else (band,0)
            row=summary(key,start+offset,min(start+length,56)+offset)
            valid=row["days"]==length
            row.update(band=band,interval_days=length,complete=valid)
            for k in ("orders","aov","gmv"):
                row[k+"_change_pct"]=pct(row[k],values[-1][k]) if values and valid else None
            values.append(row)
        assert sum(v["orders"] for v in values)==summary(key,offset,56+offset)["orders"]
        data[f"{band}-{length}"]=values
same=paired("night",0,28,"night",28,56)
day_pair=paired("day",-56,0,"day",0,56)
before=summary("day",-56,0)

# Paired, customer-clustered uncertainty for the two order-weighted means.
# Each customer's influence includes all of their orders in both halves.
halves=data["night-28"]
influence=Counter()
for i,row in enumerate(halves):
    for user,v in window("night",i*28,(i+1)*28):
        influence[user]+=(2*i-1)*(v/100-row["aov"])/row["orders"]
se=math.sqrt(sum(x*x for x in influence.values())*len(influence)/(len(influence)-1))
diff=halves[1]["aov"]-halves[0]["aov"]
interval=[diff-1.96*se,diff+1.96*se]
print("AOV difference and 95% interval",diff,interval)
from basket_model import model
basket=model(data)
print("Basket model",basket["cases"][0])
(ROOT/"results/basket_growth.json").write_text(json.dumps(dict(basket=basket,interval=interval,same=same,
        day_pair=day_pair,halves=halves),indent=2)+"\n",encoding="utf8")
public=dict(data=data,same=same,day_pair=day_pair,interval=interval,basket=basket)
(ROOT/"docs/trends.js").write_text("const trends="+json.dumps(public,separators=(",",":"))+";\n",encoding="utf8")
print("Common buyers",same,day_pair)
print("Before",before)
for length in [1,5,7,28]:
    rows=[r for r in data[f"night-{length}"] if r["complete"]][1:]
    rising=[r for r in rows if r["orders_change_pct"]>0]
    print(length,"days, comparisons",len(rows),"orders up",len(rising),"both up",sum(r["aov_change_pct"]>0 for r in rising))
with (OUT/"Night_Order_Trends.csv").open("w",encoding="utf-8-sig",newline="") as f:
    cols=["band","interval_days","start","end","days","complete","orders","orders_change_pct","orders_daily",
          "aov","aov_change_pct","median","gmv","gmv_change_pct","buyers"]
    writer=csv.DictWriter(f,fieldnames=cols)
    writer.writeheader()
    for values in data.values():
        for r in values:
            writer.writerow({k:round(x,6) if isinstance(x,float) else x for k,x in r.items()})
html=(ROOT/"night_trends.template.html").read_text(encoding="utf8")
payload=dict(data=data,same=same,day_pair=day_pair,before=before)
(OUT/"Night_Order_Trends.html").write_text(html.replace("__DATA__",json.dumps(payload,separators=(",",":"))),encoding="utf8")
