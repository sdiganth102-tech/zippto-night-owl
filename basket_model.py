"""Order value sensitivities with the existing forecast's launch-period unit costs."""
import json
import math
from pathlib import Path

def model(data):
    cube=json.loads((Path(__file__).parent/"docs/metrics.json").read_text(encoding="utf8"))["cube"]
    n,gmv,actual,*_=cube["All|post|night|both"]
    base=gmv/n
    fixed=cube["All|post|night|both"][8]/8
    unit=cube["All|post|night|both"][7]/n
    volume=cube["All|16|night|both"][0]
    assert math.isclose(unit*n-8*fixed,actual,abs_tol=.01)
    assert math.isclose(base,data["night-56"][0]["aov"]) and volume==data["night-7"][-1]["orders"]
    target=base+(fixed/volume-unit)/.22
    cases=[]
    for days in (28,7,5):
        blocks=[r for r in data[f"night-{days}"] if r["complete"]]
        start,end=blocks[0],blocks[-1]
        span=(len(blocks)-1)*days/7
        rate=(end["aov"]/start["aov"])**(1/span)-1
        order_rate=(end["orders"]/start["orders"])**(1/span)-1
        for decline in (False,True):
            g=order_rate if decline else 0
            net=0
            result=dict(days=days,decline=decline,weekly_aov_rate=rate,weekly_order_rate=g,
                        first_week=None,forecast_recovered=None,full_recovery=None)
            for w in range(1,53):
                aov=base*(1+rate)**w
                orders=volume*(1+g)**w
                cm=orders*(unit+.22*(aov-base))-fixed
                net+=cm
                for k,value in (("first_week",cm),("forecast_recovered",net),("full_recovery",net+actual)):
                    if value>=0 and result[k] is None:
                        result[k]=w
                if w in (13,26,52):
                    result[str(w)]=dict(aov=aov,orders=orders,weekly_cm=cm,total_cm=net)
            if not decline and rate>0:
                result["mechanical_week"]=math.ceil(math.log(target/base)/math.log1p(rate))
            cases.append(result)
    return dict(base=base,fixed=fixed,unit=unit,volume=volume,target=target,cases=cases)
