"""Generate the public chat reference file from verified, aggregate outputs."""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build(run):
    validation = json.loads((run / "validation.json").read_text(encoding="utf8"))
    metrics = json.loads((ROOT / "docs/metrics.json").read_text(encoding="utf8"))
    fields = ("files raw_orders utc band_changes date_changes city_edits raw_refunds "
              "raw_tests raw_cancelled blank_promos blank_delivery_times raw_cities "
              "exact_copies duplicates cancelled tests refunds").split()
    audit = {k:validation["audit"][k] for k in fields}
    if validation["status"] != "PASS" or audit["files"]["orders"][1] != metrics["cube"]["All|full|all|both"][0]:
        raise ValueError("Run the CSV checks and rebuild the matching dashboard first.")
    if set(audit["files"]) != {"orders","customers","riders","stores","experiment_assignment","cost_rider_by_hour"}:
        raise ValueError("Review the file list before publishing new inputs.")
    cases = {}
    def add(key,row):
        cases[key] = [round(float(row[k]),2) for k in ("cm_13w","cm_26w")]
        for field in ("weekly_break_even","forecast_recovered","full_recovery"):
            cases[key].append(int(float(row[field])) if row[field] else None)
    with (ROOT / "results/operating_cases.csv").open(encoding="utf8") as f:
        for row in csv.DictReader(f):
            add("|".join(f"{float(row[k]):g}" for k in ("cut_pct","growth_pct","shift_inr","saving_per_order_inr")),row)
    with (ROOT / "results/outlook_cases.csv").open(encoding="utf8") as f:
        for row in csv.DictReader(f):
            row.update(forecast_recovered=row["future_balance_recovered"],full_recovery=row["historical_loss_recovered"])
            add(f"{row['policy']}|{float(row['growth'])*100:g}",row)
    studies=json.loads((ROOT/"results/experiments.json").read_text(encoding="utf8"))
    for study in studies:
        if study["status"] not in {"Completed","Proposed","Running"} or not (ROOT/study["source"]).is_file():
            raise ValueError("Each experiment needs a status and a supporting file.")
    payload={"audit":audit,"cases":cases,"studies":studies}
    (ROOT/"docs/chat-data.js").write_text("const chatData = "+json.dumps(payload,separators=(",",":"),allow_nan=False)+";\n",encoding="utf8")


if __name__=="__main__":
    build(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"runs/check1")
