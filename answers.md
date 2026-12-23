# Zippto Night Owl | Answer table

Run [night_owl.py](night_owl.py) with the original ZIP to build the SQLite tables and regenerate these answers. Launch covers 28 September through 22 November 2026 IST. Night includes midnight and ends before 04:00. Refunds use the original order's date, city and band. Q6 and Q7 use the cost sheet's explicit GMV formula. The fixed cost includes all enabled store-nights.

| # | Metric | Answer | SQLite query |
|---|---|---|---|
| 1 | Delivered orders, all 16 weeks | 316,981 | `SELECT count(*) FROM delivered` |
| 2 | Net GMV by city (INR), ranked | Bengaluru · 32,123,771.74<br>Mumbai · 29,164,027.49<br>Gurugram · 17,017,372.66<br>Hyderabad · 16,815,852.52 | `SELECT city,round(sum(gmv-refund),2) AS net_gmv FROM launch GROUP BY city ORDER BY net_gmv DESC` |
| 3 | Night share (%) | 16.8904 | `SELECT round(100.0*avg(band='night'),4) FROM launch` |
| 4 | AOV (INR) | day · 575.3<br>night · 475.08 | `SELECT band,round(avg(gmv),2) FROM launch GROUP BY band` |
| 5 | On time (%) | day · 66.584<br>night · 80.3122 | `SELECT band,round(100.0*avg(on_time),4) FROM launch GROUP BY band` |
| 6 | Margin per order (INR) | day · 97.17<br>night · -21.52 | `SELECT band,round(sum(cm)/sum(orders),2) FROM economics GROUP BY band` |
| 7 | Lowest night margin per order (INR) | Hyderabad · -52.14 | `SELECT city,round(cm/orders,2) FROM economics WHERE band='night' ORDER BY cm/orders LIMIT 1` |
| 8 | Night repeat (%) | 85.7159 | `SELECT round(100.0*avg(n>=2),4) FROM (SELECT customer_id,count(*) n FROM launch WHERE band='night' GROUP BY customer_id)` |
| 9 | Refunded GMV (%) | day · 1.8104<br>night · 2.7188 | `SELECT band,round(100.0*sum(refund)/sum(gmv),4) FROM launch GROUP BY band` |
| 10 | Duplicate rows removed | 3,702 | `SELECT count(*)-count(DISTINCT order_id) FROM orders` |
| 11 | Raw UTC rows | 102,224 | `SELECT count(*) FROM orders WHERE substr(created_at,-1)='Z'` |
| 12 | Free, control orders per assignee and lift (%) | 0.746706 · 0.650129 · 14.855 | `WITH rates AS ( SELECT a.experiment_group AS arm,1.0*count(l.order_id)/count(DISTINCT a.customer_id) AS rate FROM experiment_assignment a LEFT JOIN launch l ON a.customer_id=l.customer_id AND l.band='night' GROUP BY a.experiment_group) SELECT round(f.rate,6),round(c.rate,6),round(100*(f.rate/c.rate-1),4) FROM rates f CROSS JOIN rates c WHERE f.arm='free_delivery' AND c.arm='control'` |
