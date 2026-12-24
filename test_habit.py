"""Recount the published weekly cohorts directly from the supplied raw ZIP."""
import csv
import io
import json
import unittest
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
ARCHIVE = ROOT/"zippto_night_owl_v1.1.zip"


@unittest.skipUnless(ARCHIVE.exists(), "Requires the original Zippto v1.1 dataset")
class WeeklyReturns(unittest.TestCase):
    def test_weekly_counts(self):
        deliveries = {}
        with ZipFile(ARCHIVE) as z, z.open("orders.csv") as source:
            for r in csv.DictReader(io.TextIOWrapper(source, encoding="utf8")):
                if r["status"] != "DELIVERED" or r["is_test"] != "False":
                    continue
                ts = r["created_at"]
                t = datetime.fromisoformat(ts.rstrip("Z"))
                if ts.endswith("Z"):
                    t += timedelta(minutes=330)
                deliveries[r["order_id"]] = r["customer_id"], t.date(), t.hour < 4
        self.assertEqual(len(deliveries), 316981)
        first = {}
        for user, day, night in deliveries.values():
            if night:
                first[user] = min(day, first.get(user, day))

        calendar = defaultdict(list)
        event = defaultdict(list)
        for user, day, night in deliveries.values():
            if user not in first:
                continue
            calendar[1+(day-date(2026,8,3)).days//7].append((user,day,night))
            delta = (day-first[user]).days
            if first[user] <= date(2026,10,25) and 1 <= abs(delta) <= 28:
                week = (1 if delta>0 else -1)*((abs(delta)+6)//7)
                event[week].append((user,day,night))

        js = (ROOT/"docs/habit-data.js").read_text(encoding="utf8")
        public = json.loads(js.split("=",1)[1].strip().rstrip(";"))
        self.assertEqual(public["calendar"]["customers"], len(first))
        self.assertEqual(public["event"]["customers"], sum(v<=date(2026,10,25) for v in first.values()))
        for key, groups in [("calendar",calendar), ("event",event)]:
            data = public[key]
            self.assertEqual([r["week"] for r in data["rows"]], sorted(groups))
            for r in data["rows"]:
                rows = groups[r["week"]]
                self.assertEqual(r["orders"], len(rows))
                self.assertEqual(r["night"], sum(n for u,d,n in rows))
                self.assertEqual(r["active"], len({u for u,d,n in rows}))
                self.assertEqual(r["night_buyers"], len({u for u,d,n in rows if n}))
                self.assertAlmostEqual(r["per_customer"], len(rows)/data["customers"])
                self.assertAlmostEqual(r["ordering_days_per_customer"], len({(u,d) for u,d,n in rows})/data["customers"])
        nights = [{u for u,d,n in event[w] if n} for w in range(1,5)]
        after = public["event"]["after"]
        self.assertEqual(after["any_night"], len(set.union(*nights)))
        self.assertEqual(after["every_night_week"], len(set.intersection(*nights)))


if __name__ == "__main__":
    unittest.main()
