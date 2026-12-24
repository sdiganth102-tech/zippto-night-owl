"""Public checks for the Experiment views and CFO calculations."""
import math
import unittest
import json
from pathlib import Path

from basket_model import model

ROOT = Path(__file__).resolve().parent
trends=json.loads((ROOT/"docs/trends.js").read_text(encoding="utf8").strip().removeprefix("const trends=").removesuffix(";"))
cube=json.loads((ROOT/"docs/metrics.json").read_text(encoding="utf8"))["cube"]


class StudyTests(unittest.TestCase):
    def test_trends(self):
        for key,rows in trends["data"].items():
            band,step=key.split("-")
            ref=cube["All|pre|day|both" if band=="before" else f"All|post|{band}|both"]
            self.assertEqual(sum(r["days"] for r in rows),56)
            self.assertEqual(sum(r["orders"] for r in rows),ref[0])
            self.assertAlmostEqual(sum(r["orders"]*r["aov"] for r in rows),ref[1])
            self.assertEqual(sum(not r["complete"] for r in rows),int(step=="5"))
            if step=="5":
                self.assertIsNone(rows[-1]["orders_change_pct"])
        self.assertEqual(trends["same"]["count"],5865)
        self.assertTrue(trends["interval"][0]<0<trends["interval"][1])

    def test_contribution(self):
        b=model(trends["data"])
        self.assertEqual(b,trends["basket"])
        self.assertEqual(b,json.loads((ROOT/"results/basket_growth.json").read_text())["basket"])
        self.assertAlmostEqual(b["target"],584.620837875,places=6)
        n=cube["All|post|night|both"][0]
        avg_fee=25*cube["All|post|night|control"][0]/n
        discount=318078.94/n
        for case in b["cases"]:
            balance=0
            positive=[]
            for w in range(1,53):
                basket=b["base"]*(1+case["weekly_aov_rate"])**w
                vol=3538*(1+case["weekly_order_rate"])**w
                contribution=vol*(.22*(basket-discount)+avg_fee-58-7)-16*2300*7
                if contribution>=0:
                    positive.append(w)
                balance+=contribution
                if str(w) in case:
                    self.assertAlmostEqual(balance,case[str(w)]["total_cm"],places=5)
            self.assertEqual(case["first_week"],min(positive,default=None))
        flat,declining=b["cases"][:2]
        self.assertEqual(round(flat["26"]["total_cm"]),-2104299)
        self.assertEqual(round(declining["26"]["total_cm"]),-2847597)
        self.assertEqual(flat["mechanical_week"],242)
        self.assertIsNone(flat["first_week"])
        self.assertTrue(math.isclose(flat["52"]["aov"],496.83,abs_tol=.005))
