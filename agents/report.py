"""Write the outcome of the independent check beside the cleaned files."""
import json


def save_report(run, audit=None, totals=None, error=None):
    result = {"status": "FAIL", "error": error} if error else {
        "status": "PASS", "audit": audit, "totals": totals,
    }
    (run / "validation.json").write_text(
        json.dumps(result, default=str, indent=2) + "\n", encoding="utf-8")
    if error:
        text = f"# Zippto CSV verification failed\n\n{error}\n\nDo not use this run for analysis.\n"
    else:
        text = summary(audit, totals)
    (run / "quality_report.md").write_text(text, encoding="utf-8")


def summary(a, t):
    rows = [
        "# Zippto Night Owl | CSV quality report",
        "",
        f"**PASS** · The checker matched {t['delivered']:,} delivered orders and all five reference files "
        "to the original v1.1 ZIP. It found no missing or extra deliveries, mismatched fields or unlinked refunds.",
        "",
        "## Files checked",
        "",
        "| CSV | Input rows | Output rows |",
        "|---|---:|---:|",
    ]
    for name, (before, after) in a["files"].items():
        rows.append(f"| [{name}.csv](cleaned/{name}.csv) | {before:,} | {after:,} |")
    rows += [
        "",
        "## How raw order events became delivered orders",
        "",
        "Each step starts with the previous step’s remaining rows. The refund amounts stay on the original purchases.",
        "",
        "| Step | Before | Rows taken out | After |",
        "|---|---:|---:|---:|",
    ]
    count = a["raw_orders"]
    for label, key in [
        ("Keep one copy per normalized event ID", "duplicates"),
        ("Exclude test records", "tests"),
        ("Exclude cancelled orders", "cancelled"),
        ("Attach negative refunds to deliveries using the ID before -R", "refunds"),
    ]:
        rows.append(f"| {label} | {count:,} | {a[key]:,} | {count-a[key]:,} |")
        count -= a[key]
    rows += [
        "",
        "## What changed",
        "",
        "These raw counts overlap. Each describes a separate check on the original events.",
        "",
        f"- **City** · Standardized {a['city_edits']:,} rows across {a['raw_cities']} spellings using the store city. "
        "The checker resolved aliases separately, then matched each delivery against its customer, rider and store.",
        f"- **Time zone** · Converted {a['utc']:,} UTC rows to IST and retained app times in IST. "
        f"This changed the date on {a['date_changes']:,} rows and the day/night band on {a['band_changes']:,}. "
        "Night starts at midnight and ends just before 04:00 IST.",
        f"- **Duplicates** · {a['exact_copies']:,} copies matched exactly. Another "
        f"{a['duplicates'] - a['exact_copies']:,} matched after resolving city and time. Conflicting copies stop the run.",
        f"- **Exclusions** · The source contained {a['raw_tests']:,} test flags and {a['raw_cancelled']:,} cancellations. "
        "The table above excludes repeated records first and counts test cancellations only once.",
        f"- **Refunds** · {a['raw_refunds']:,} negative raw rows became {a['refunds']:,} unique refunds. "
        "Each belongs to a delivered order with the same customer and store. Refund amounts are positive in the output. "
        "Net GMV equals gross GMV less the refund, attributed to the original order time.",
        f"- **Missing fields** · Preserved {a['blank_promos']:,} raw blank promo codes as optional. "
        f"All {a['blank_delivery_times']:,} missing delivery durations belonged to non-delivery events. "
        "Every retained order has a valid duration and promise.",
        "",
        "## Cross-checks",
        "",
        f"- Across all 16 weeks, gross GMV of ₹{t['gmv']:,.2f} less ₹{t['refund_amount']:,.2f} in refunds "
        f"gives ₹{t['net_gmv']:,.2f} in net GMV.",
        f"- Of {t['since_launch']:,} orders since 28 September 2026, {t['night_since_launch']:,} were night orders. "
        "Each night order came from a night-enabled store.",
        f"- The assignment roster includes {t['assignees_without_night_orders']:,} people with no night purchase "
        "since launch. Keep them in experiment denominators. The group column on earlier orders identifies the later assignment.",
        "- Hourly rider costs cover every hour from 0 to 23. Each reference table has unique keys and matches the source.",
        "",
        "The checker independently reconstructs deliveries and compares every output column, including IST dates, "
        "fees, discounts, order timing, experiment group and refund amounts. Passing confirms consistency with "
        "the supplied data and cleaning rules. It cannot establish whether the source recorded real events correctly.",
    ]
    return "\n".join(rows) + "\n"
