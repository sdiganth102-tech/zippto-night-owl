# Zippto Night Owl | CSV quality report

**PASS** · The checker matched 316,981 delivered orders and all five reference files to the original v1.1 ZIP. It found no missing or extra deliveries, mismatched fields or unlinked refunds.

## Files checked

| CSV | Input rows | Output rows |
|---|---:|---:|
| customers.csv | 42,000 | 42,000 |
| stores.csv | 28 | 28 |
| riders.csv | 240 | 240 |
| experiment_assignment.csv | 42,000 | 42,000 |
| cost_rider_by_hour.csv | 24 | 24 |
| orders.csv | 340,249 | 316,981 |

## How raw order events became delivered orders

Each step starts with the previous step’s remaining rows. The refund amounts stay on the original purchases.

| Step | Before | Rows taken out | After |
|---|---:|---:|---:|
| Keep one copy per normalized event ID | 340,249 | 3,702 | 336,547 |
| Exclude test records | 336,547 | 900 | 335,647 |
| Exclude cancelled orders | 335,647 | 8,661 | 326,986 |
| Attach negative refunds to deliveries using the ID before -R | 326,986 | 10,005 | 316,981 |

## What changed

These raw counts overlap. Each describes a separate check on the original events.

- **City** · Standardized 102,359 rows across 13 spellings using the store city. The checker resolved aliases separately, then matched each delivery against its customer, rider and store.
- **Time zone** · Converted 102,224 UTC rows to IST and retained app times in IST. This changed the date on 10,423 rows and the day/night band on 17,710. Night starts at midnight and ends just before 04:00 IST.
- **Duplicates** · 1,133 copies matched exactly. Another 2,569 matched after resolving city and time. Conflicting copies stop the run.
- **Exclusions** · The source contained 917 test flags and 8,793 cancellations. The table above excludes repeated records first and counts test cancellations only once.
- **Refunds** · 10,128 negative raw rows became 10,005 unique refunds. Each belongs to a delivered order with the same customer and store. Refund amounts are positive in the output. Net GMV equals gross GMV less the refund, attributed to the original order time.
- **Missing fields** · Preserved 280,899 raw blank promo codes as optional. All 18,921 missing delivery durations belonged to non-delivery events. Every retained order has a valid duration and promise.

## Cross-checks

- Across all 16 weeks, gross GMV of ₹179,631,206.20 less ₹3,374,553.45 in refunds gives ₹176,256,652.75 in net GMV.
- Of 173,726 orders since 28 September 2026, 29,343 were night orders. Each night order came from a night-enabled store.
- The assignment roster includes 33,032 people with no night purchase since launch. Keep them in experiment denominators. The group column on earlier orders identifies the later assignment.
- Hourly rider costs cover every hour from 0 to 23. Each reference table has unique keys and matches the source.

The checker independently reconstructs deliveries and compares every output column, including IST dates, fees, discounts, order timing, experiment group and refund amounts. Passing confirms consistency with the supplied data and cleaning rules. It cannot establish whether the source recorded real events correctly.
