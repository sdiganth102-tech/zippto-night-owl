# Zippto CSV agents

Run both agents from this project directory with Python 3.11 or later and pandas 2.2 or later.
The original archive should be named `zippto_night_owl_v1.1.zip`. An alternative ZIP path can be supplied as the first argument.

```powershell
python run_agents.py
```

The cleaner and checker run in separate processes, entirely locally. They use deterministic rules for the Zippto v1.1 schema. No API keys or model calls are needed. Each execution creates a new directory under `runs/`. The raw ZIP stays unchanged.

## Output

Use a run only if `validation.json` says `PASS`. Open `quality_report.md` for counts and checks. A failed agent stops the command with a nonzero exit status. An unfinished folder can contain partial results.

- `cleaned/orders.csv` contains one row per genuine delivered order. Source timestamps become `created_at_ist` with the explicit +05:30 offset. `hour_ist`, `hour_band`, `since_launch` and `on_time` use the order time and promised minutes.
- `refund_amount` is a positive amount in rupees. `net_gmv` already subtracts it. Keep `gmv` for AOV. Blank promo codes are intentional.
- The other five CSVs keep their original names. Use the entire assignment file as the population for experiment metrics. The order-level experiment field identifies each customer's eventual group, including on pre-launch rows.
- `cleaning.json` records changes. The independent checker reads the ZIP again, compares all output fields and verifies the cleaning counts. It uses Python date and decimal operations without importing the cleaner.

## Recheck a run and test the pipeline

Replace `runs/check1` with the specific run directory being checked. Rechecking refreshes its verification reports.

```powershell
python -m agents.checker zippto_night_owl_v1.1.zip runs/check1
python -m unittest -v test_agents
```

The tests create small temporary CSVs and deliberately introduce errors. Keep the raw archive and all row-level outputs out of the public repository.
