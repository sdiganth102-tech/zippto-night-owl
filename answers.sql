-- SQLite. Load raw orders, stores, cost_rider_by_hour, experiment_assignment and the single costs row as in night_owl.py.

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

-- Q1. Delivered orders, all 16 weeks
SELECT count(*) FROM delivered;

-- Q2. Net GMV by city (INR), ranked
SELECT city,round(sum(gmv-refund),2) AS net_gmv FROM launch GROUP BY city ORDER BY net_gmv DESC;

-- Q3. Night share (%)
SELECT round(100.0*avg(band='night'),4) FROM launch;

-- Q4. AOV (INR)
SELECT band,round(avg(gmv),2) FROM launch GROUP BY band;

-- Q5. On time (%)
SELECT band,round(100.0*avg(on_time),4) FROM launch GROUP BY band;

-- Q6. Margin per order (INR)
SELECT band,round(sum(cm)/sum(orders),2) FROM economics GROUP BY band;

-- Q7. Lowest night margin per order (INR)
SELECT city,round(cm/orders,2) FROM economics WHERE band='night' ORDER BY cm/orders LIMIT 1;

-- Q8. Night repeat (%)
SELECT round(100.0*avg(n>=2),4) FROM (SELECT customer_id,count(*) n FROM launch WHERE band='night' GROUP BY customer_id);

-- Q9. Refunded GMV (%)
SELECT band,round(100.0*sum(refund)/sum(gmv),4) FROM launch GROUP BY band;

-- Q10. Duplicate rows removed
SELECT count(*)-count(DISTINCT order_id) FROM orders;

-- Q11. Raw UTC rows
SELECT count(*) FROM orders WHERE substr(created_at,-1)='Z';

-- Q12. Free, control orders per assignee and lift (%)
WITH rates AS (
SELECT a.experiment_group AS arm,1.0*count(l.order_id)/count(DISTINCT a.customer_id) AS rate
FROM experiment_assignment a LEFT JOIN launch l ON a.customer_id=l.customer_id AND l.band='night'
GROUP BY a.experiment_group)
SELECT round(f.rate,6),round(c.rate,6),round(100*(f.rate/c.rate-1),4)
FROM rates f CROSS JOIN rates c WHERE f.arm='free_delivery' AND c.arm='control';
