"""Public regression checks. No raw data required. Run python -m unittest test_results."""
import json
import unittest
from pathlib import Path
import math

root=Path(__file__).resolve().parent
data=json.loads((root/"docs/metrics.json").read_text(encoding="utf8"))
cube=data["cube"]
class TestResults(unittest.TestCase):
    def test_data_shape(self):
        self.assertEqual(len(cube),4392)
        self.assertEqual(cube["All|full|all|both"][0],316981)
        self.assertEqual(cube["All|pre|all|both"][0],143255)
        self.assertEqual(cube["All|post|all|both"][0],173726)
        for key,row in cube.items():
            self.assertTrue(5<row[4]<=row[0] and 0<=row[5]<=row[4])
            self.assertTrue(math.isclose(row[2],row[7]-row[8],abs_tol=.00001))
            self.assertEqual(len(row),9)
            place,time,band,arm=key.split("|")
            for partition,idx in ((["control","free_delivery"],3),(["day","night"],2),
                                  (list(data["stores"]),0),(["pre","post"],1)):
                if [place,time,band,arm][idx] != {3:"both",2:"all",0:"All",1:"full"}[idx]:
                    continue
                parts=[]
                for value in partition:
                    new=key.split("|")
                    new[idx]=value
                    parts.append(cube.get("|".join(new),[0]*9))
                for j in [0,1,2,3,6,7,8]:
                    self.assertAlmostEqual(row[j],sum(r[j] for r in parts),delta=.00001,msg=key)
    def test_sql_answers(self):
        n=cube["All|post|night|both"]
        d=cube["All|post|day|both"]
        self.assertEqual(round(n[0]/(n[0]+d[0])*100,4),16.8904)
        self.assertEqual(round(n[5]/n[4]*100,4),85.7159)
        self.assertEqual(n[8],2060800)
        for r,expected in [(n,[475.08,80.3122,-21.52,2.7188]),(d,[575.30,66.584,97.17,1.8104])]:
            self.assertEqual([round(r[1]/r[0],2),round(100*r[3]/r[0],4),round(r[2]/r[0],2),round(r[6]*100/r[1],4)],expected)
        for city,amount in {"Bengaluru":32123771.74,"Mumbai":29164027.49,"Gurugram":17017372.66,"Hyderabad":16815852.52}.items():
            r=cube[city+"|post|all|both"]
            self.assertAlmostEqual(r[1]-r[6],amount)
        self.assertEqual(round(data["effects"]["lift_pct"]["diff"],3),14.855)
    def test_experiment(self):
        for arm,key in [("free_delivery","free"),("control","control")]:
            n=cube["All|post|night|"+arm]
            size=data["checks"][key+"_n"]
            for metric,value in [("conversion_pp",n[4]*100/size),("orders_user",n[0]/size),
                                 ("allocated_order",n[2]/n[0]),("variable_user",n[7]/size)]:
                self.assertAlmostEqual(data["effects"][metric][key],value)
        self.assertEqual(sum(f["orders"] for f in data["forecast"]),14152)
        self.assertLess(data["effects"]["decay"]["high"],0)
        self.assertGreater(data["effects"]["orders_user"]["low"],0)
        self.assertLess(data["effects"]["variable_user"]["high"],0)
if __name__=="__main__":
    unittest.main()
