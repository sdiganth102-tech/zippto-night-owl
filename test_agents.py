"""Small synthetic regression tests. They never modify the real CSV files."""
import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

from agents.checker import evaluate
from agents.cleaner import clean


def fixture(path, conflict=False):
    rows = """order_id,customer_id,store_id,rider_id,city,created_at,source_system,status,gmv,discount,delivery_fee,promo_code,promised_minutes,delivered_minutes,is_test
O1,C1,S1,R1,BLR,2026-09-27T18:30:00Z,legacy_pos,DELIVERED,10.35,0,0,,10,10.0,False
O1,C1,S1,R1,Bangalore,2026-09-28 00:00:00,app,DELIVERED,10.35,0,0,,10,10.0,False
O1-R,C1,S1,R1,Bengaluru,2026-09-28 05:00:00,app,REFUNDED,-1.25,0,0,,10,,False
O1-R,C1,S1,R1,Bengaluru,2026-09-28 05:00:00,app,REFUNDED,-1.25,0,0,,10,,False
O2,C1,S1,R1,Bengaluru,2026-09-28 04:00:00,app,DELIVERED,20,0,15,,10,12,False
O3,C1,S1,R1,Bengaluru,2026-09-27 23:59:59,app,DELIVERED,30,0,15,,10,8,False
O4,C1,S1,R1,Bengaluru,2026-09-28 03:59:59,app,DELIVERED,40,0,0,,10,8,False
O5,C1,S1,R1,Bengaluru,2026-09-28 12:00:00,app,CANCELLED,10,0,15,,10,,False
T1,C_TEST_QA,S1,R1,Bengaluru,2026-09-28 12:00:00,app,DELIVERED,1,0,0,,10,10,True
"""
    if conflict:
        rows = rows.replace("10.35", "10.34", 1)
    with ZipFile(path, "w") as z:
        z.writestr("orders.csv", rows)
        z.writestr("riders.csv", "rider_id,city\nR1,Bengaluru\n")
        z.writestr("stores.csv", "store_id,city,night_enabled\nS1,Bengaluru,True\n")
        z.writestr("customers.csv", "customer_id,city,signup_date\nC1,Bengaluru,2026-07-01\nC2,Bengaluru,2026-07-10\n")
        z.writestr("experiment_assignment.csv", "customer_id,experiment_group,assigned_at\n"
                   "C1,free_delivery,2026-09-28\nC2,control,2026-09-28\n")
        z.writestr("cost_rider_by_hour.csv", "hour,rider_cost_per_order\n" +
                   "".join(f"{h},58.0\n" for h in range(24)))


class PipelineTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.source = Path(temp.name) / "sample.zip"
        self.run = Path(temp.name) / "run"
        fixture(self.source)

    def test_end_to_end(self):
        subprocess.run([sys.executable, "-B", Path(__file__).with_name("run_agents.py"),
                        self.source, "--run", self.run], check=True)
        with (self.run / "cleaned/orders.csv").open() as file:
            orders = list(csv.DictReader(file))
        self.assertEqual([r["hour_band"] for r in orders], ["night", "day", "day", "night"])
        self.assertEqual(orders[0]["created_at_ist"], "2026-09-28T00:00:00+05:30")
        self.assertEqual(orders[0]["on_time"], "True")
        self.assertEqual(orders[0]["net_gmv"], "9.10")
        self.assertEqual(orders[2]["since_launch"], "False")
        result = json.loads((self.run / "validation.json").read_text())
        self.assertEqual(result["status"], "PASS")
        self.assertEqual(result["totals"]["assignees_without_night_orders"], 1)

    def test_conflicting_copies(self):
        fixture(self.source, conflict=True)
        with self.assertRaisesRegex(ValueError, "Conflicting"):
            clean(self.source, self.run)

    def test_detect_corruption(self):
        clean(self.source, self.run)
        for name, before, after in [
            ("orders", "9.10", "9.11"), ("orders", ",night,", ",day,"),
            ("orders", "O2,", "O1,"), ("customers", "C2,", "C3,"),
            ("riders", "R1,", "R2,"), ("stores", "True", "False"),
            ("cost_rider_by_hour", "58.0", "58.1"), ("experiment_assignment", "control", "free_delivery"),
        ]:
            with self.subTest(table=name, change=before):
                file = self.run / "cleaned" / (name + ".csv")
                original = file.read_text()
                self.assertIn(before, original)
                file.write_text(original.replace(before, after, 1))
                with self.assertRaises(ValueError):
                    evaluate(self.source, self.run)
                self.assertEqual(json.loads((self.run / "validation.json").read_text())["status"], "FAIL")
                file.write_text(original)


if __name__ == "__main__":
    unittest.main()
