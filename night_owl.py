"""Run python night_owl.py beside the v1.1 ZIP. Requires pandas, numpy and scipy."""
from pathlib import Path
from zipfile import ZipFile
import json
import sqlite3
import pandas as pd
import numpy as np
from scipy import stats

root = Path(__file__).resolve().parent
db = sqlite3.connect(":memory:")


def read(sql):
    return pd.read_sql_query(sql, db)


with ZipFile(root / "zippto_night_owl_v1.1.zip") as archive:
    for name in ["orders", "stores", "cost_rider_by_hour", "experiment_assignment", "customers"]:
        frame = pd.read_csv(archive.open(name + ".csv"))
        frame.to_sql(name, db, index=False, chunksize=10000)
    costs = json.loads(archive.read("cost_sheet.json"))
    pd.DataFrame([costs]).to_sql("costs", db, index=False)

setup = """
CREATE TABLE normalized AS
SELECT o.*, s.city AS canonical, s.night_enabled,
       CASE WHEN substr(created_at,-1)='Z' THEN datetime(created_at,'+330 minutes')
            ELSE datetime(created_at) END AS ist
FROM orders o LEFT JOIN stores s USING(store_id);

CREATE TABLE unique_events AS
SELECT * FROM (SELECT *,row_number() OVER (PARTITION BY order_id ORDER BY rowid) rn FROM normalized)
WHERE rn=1;

CREATE TABLE refunds AS
SELECT substr(order_id,1,length(order_id)-2) AS original_id, sum(-gmv) AS refunded
FROM unique_events WHERE status='REFUNDED' AND is_test=0 GROUP BY 1;
CREATE UNIQUE INDEX refund_id ON refunds(original_id);

CREATE TABLE delivered AS
SELECT o.order_id,o.customer_id,o.store_id,o.canonical AS city,o.ist,o.night_enabled,
       date(o.ist) AS dt,cast(strftime('%H',o.ist) AS integer) AS hr,
       CASE WHEN time(o.ist)<'04:00:00' THEN 'night' ELSE 'day' END AS band,
       o.gmv,o.discount,o.delivery_fee,coalesce(r.refunded,0) AS refund,
       o.delivered_minutes<=o.promised_minutes AS on_time
FROM unique_events o LEFT JOIN refunds r ON r.original_id=o.order_id
WHERE o.status='DELIVERED' AND o.is_test=0;

CREATE TABLE launch AS
SELECT d.*, a.experiment_group, 1+cast((julianday(dt)-julianday('2026-09-28'))/7 AS integer) AS wk,
       gross_margin_on_goods*(gmv-discount)+delivery_fee AS revenue,
       rider_cost_per_order AS rider, packaging_cost_per_order AS pack,
       gross_margin_on_goods*(gmv-discount)+delivery_fee-rider_cost_per_order-packaging_cost_per_order AS variable_cm
FROM delivered d LEFT JOIN cost_rider_by_hour h ON d.hr=h.hour
LEFT JOIN experiment_assignment a USING(customer_id) CROSS JOIN costs
WHERE dt>='2026-09-28';

-- End the study on the final delivery date. Later refund postings do not add a night.
CREATE TABLE calendar AS
WITH RECURSIVE days(dt) AS (
 SELECT '2026-09-28' UNION ALL SELECT date(dt,'+1 day') FROM days WHERE dt<(SELECT max(dt) FROM launch)
)
SELECT s.city,s.store_id,days.dt,night_store_cost_per_store_per_night_inr AS fixed,
       coalesce(n.orders,0) AS orders
FROM stores s CROSS JOIN days CROSS JOIN costs
LEFT JOIN (SELECT store_id,dt,count(*) AS orders FROM launch WHERE band='night' GROUP BY 1,2) n
ON s.store_id=n.store_id AND n.dt=days.dt WHERE s.night_enabled=1;

CREATE VIEW economics AS
WITH totals AS (
 SELECT city,band,count(*) AS orders,sum(gmv) AS gmv,sum(discount) AS discount,
 sum(delivery_fee) AS fees,sum(revenue) AS revenue,sum(rider) AS rider,sum(pack) AS pack,
 sum(variable_cm) AS variable_cm,sum(refund) AS refunded
 FROM launch GROUP BY city,band
)
SELECT t.*,coalesce(f.fixed,0) AS fixed,variable_cm-coalesce(f.fixed,0) AS cm
FROM totals t LEFT JOIN (SELECT city,sum(fixed) AS fixed FROM calendar GROUP BY city) f
ON t.city=f.city AND t.band='night';
"""
db.executescript(setup)

checks = {
    "Invalid timestamps or stores": "SELECT count(*) FROM normalized WHERE ist IS NULL OR canonical IS NULL",
    "Conflicting copies": """SELECT count(*)-(SELECT count(*) FROM unique_events) FROM
          (SELECT DISTINCT order_id,customer_id,store_id,rider_id,canonical,ist,
          status,gmv,discount,delivery_fee,promo_code,promised_minutes,delivered_minutes,is_test FROM normalized)""",
    "Bad refunds": """SELECT count(*) FROM unique_events r LEFT JOIN delivered d ON substr(r.order_id,1,length(r.order_id)-2)=d.order_id
       WHERE r.status='REFUNDED' AND (substr(r.order_id,-2)<>'-R' OR r.gmv>=0 OR d.order_id IS NULL OR r.customer_id<>d.customer_id)""",
    "Missing cost, assignment or timing": """SELECT count(*) FROM launch WHERE variable_cm IS NULL
          OR experiment_group IS NULL OR on_time IS NULL OR (band='night' AND night_enabled=0)""",
    "Repeated assignment": "SELECT count(*)-count(DISTINCT customer_id) FROM experiment_assignment",
    "Delivery join mismatch": "SELECT (SELECT count(*) FROM delivered WHERE dt>='2026-09-28')-count(*) FROM launch"
}
for label, sql in checks.items():
    count = db.execute(sql).fetchone()[0]
    assert count == 0, (label, count)

queries = [
("Delivered orders, all 16 weeks", "SELECT count(*) FROM delivered"),
("Net GMV by city (INR), ranked", "SELECT city,round(sum(gmv-refund),2) AS net_gmv FROM launch GROUP BY city ORDER BY net_gmv DESC"),
("Night share (%)", "SELECT round(100.0*avg(band='night'),4) FROM launch"),
("AOV (INR)", "SELECT band,round(avg(gmv),2) FROM launch GROUP BY band"),
("On time (%)", "SELECT band,round(100.0*avg(on_time),4) FROM launch GROUP BY band"),
("Margin per order (INR)", "SELECT band,round(sum(cm)/sum(orders),2) FROM economics GROUP BY band"),
("Lowest night margin per order (INR)", "SELECT city,round(cm/orders,2) FROM economics WHERE band='night' ORDER BY cm/orders LIMIT 1"),
("Night repeat (%)", "SELECT round(100.0*avg(n>=2),4) FROM (SELECT customer_id,count(*) n FROM launch WHERE band='night' GROUP BY customer_id)"),
("Refunded GMV (%)", "SELECT band,round(100.0*sum(refund)/sum(gmv),4) FROM launch GROUP BY band"),
("Duplicate rows removed", "SELECT count(*)-count(DISTINCT order_id) FROM orders"),
("Raw UTC rows", "SELECT count(*) FROM orders WHERE substr(created_at,-1)='Z'"),
("Free, control orders per assignee and lift (%)", """WITH rates AS (
SELECT a.experiment_group AS arm,1.0*count(l.order_id)/count(DISTINCT a.customer_id) AS rate
FROM experiment_assignment a LEFT JOIN launch l ON a.customer_id=l.customer_id AND l.band='night'
GROUP BY a.experiment_group)
SELECT round(f.rate,6),round(c.rate,6),round(100*(f.rate/c.rate-1),4)
FROM rates f CROSS JOIN rates c WHERE f.arm='free_delivery' AND c.arm='control'""")
]

lines = ["# Zippto Night Owl | Answer table", "",
         "Run [night_owl.py](night_owl.py) with the original ZIP to build the SQLite tables and regenerate these answers. "
         "Launch covers 28 September through 22 November 2026 IST. Night includes midnight and ends before 04:00. "
         "Refunds use the original order's date, city and band. Q6 and Q7 use the cost sheet's explicit GMV formula. "
         "The fixed cost includes all enabled store-nights.", "",
         "| # | Metric | Answer | SQLite query |", "|---|---|---|---|"]
for index, (metric, sql) in enumerate(queries, 1):
    answer = "<br>".join(" · ".join(f"{x:,}" if isinstance(x,(int,float)) else x for x in row) for row in db.execute(sql))
    lines.append(f"| {index} | {metric} | {answer} | `{' '.join(sql.split())}` |")
    print(index, metric, answer)
(root / "answers.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
sql_header = "-- SQLite. Load raw orders, stores, cost_rider_by_hour, experiment_assignment and the single costs row as in night_owl.py.\n"
(root / "answers.sql").write_text(sql_header + setup + "\n".join(
    f"\n-- Q{num}. {title}\n{qry};" for num, (title, qry) in enumerate(queries, 1)) + "\n",encoding="utf-8")

for query in [
    "SELECT count(*) AS raw_rows,sum(city<>canonical) AS city_changes FROM normalized",
    "SELECT status,is_test,count(*) AS rows FROM unique_events GROUP BY 1,2",
    "SELECT city,count(*) AS nights,sum(orders=0) AS idle FROM calendar GROUP BY 1",
    "SELECT *,cm/orders AS cm_per_order FROM economics ORDER BY band,city",
    "SELECT band,sum(orders),sum(variable_cm),sum(fixed),sum(cm),sum(cm-0.22*refunded)/sum(orders) AS adjusted_cm_po FROM economics GROUP BY band",
    "SELECT n>=2 AS repeat,count(*) AS customers FROM (SELECT customer_id,count(*) n FROM launch WHERE band='night' GROUP BY 1) GROUP BY 1",
    "SELECT experiment_group,delivery_fee,count(*) FROM launch WHERE band='night' GROUP BY 1,2"
]:
    print(read(query).to_string(index=False))

