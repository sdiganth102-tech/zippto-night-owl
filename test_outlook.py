"""Check the report model using public aggregates and the independent JS simulator."""
import json
import shutil
import subprocess
import unittest

import night_outlook as m


class OutlookTests(unittest.TestCase):
    def test_observed_weeks(self):
        for i in range(9,17):
            result=m.project(cut=0,period=i,count=1).loc[1]
            self.assertAlmostEqual(result.weekly_cm,m.cell(period=i)[2])
            self.assertAlmostEqual(result.free,m.cell(period=i,group="free_delivery")[0])
            self.assertEqual(result.store_cost,257600)

    @unittest.skipUnless(shutil.which("node"),"Node is required for the dashboard comparison")
    def test_dashboard(self):
        script="""
        const S=require('./docs/scenario.js'), s=S.baseline(require('./docs/metrics.json'));
        const runs=[];
        for (const cut of [0,8,10,100]) for (const growth of [-1.5,0,1,2])
          for (const cadence of [1,4])
            runs.push([cut,growth,cadence,S.project({...s,cut,growth,cadence}).weeks]);
        console.log(JSON.stringify(runs))
        """
        for cut,g,cadence,weeks in json.loads(subprocess.check_output(["node","-e",script])):
            p=m.project(cut=cut/100,growth=g/100,interval=cadence)
            for row,js in zip(p.itertuples(),weeks):
                self.assertAlmostEqual(row.orders,js["orders"])
                self.assertAlmostEqual(row.weekly_cm,js["cm"])
                self.assertAlmostEqual(row.including_history,js["balance"],places=5)
                self.assertEqual(row.target_orders,js["target"])

    def test_order_and_cost_bridge(self):
        p=m.project(schedule="staged")
        self.assertEqual(p.loc[4,"active_stores"],14)
        self.assertEqual(p.loc[5,"active_stores"],12)
        self.assertEqual(p.loc[26,"store_cost"],209300)
        self.assertEqual(p.loc[26,"week_start"],"2027-05-17")
        self.assertEqual(p.loc[:26,"stranded"].sum(),386400)
        for r in p.itertuples():
            self.assertAlmostEqual(r.orders+r.coverage_loss+r.fee_loss,3538)
            self.assertAlmostEqual(r.transferred,4*r.coverage_loss)
            self.assertAlmostEqual(r.routing,r.transferred*5)
            self.assertAlmostEqual(r.variable-r.store_cost,r.weekly_cm)
        self.assertEqual(round(p.loc[26,"total_cm"]),-709040)
        self.assertIsNone(m.first(p))
        # Paying all paused costs with perfect transfer and zero extra distance
        # leaves the same economics as keeping every site open.
        no_savings=m.project(schedule="staged",transfer=1,save=0,extra=0)
        self.assertAlmostEqual(no_savings.loc[26,"total_cm"],m.project().loc[26,"total_cm"])

    def test_milestones_and_thresholds(self):
        p=m.project(schedule="staged",growth=.01)
        self.assertEqual([m.first(p,c) for c in ["weekly_cm","total_cm","including_history"]],[12,26,37])
        self.assertEqual(round(p.loc[26,"total_cm"]),14268)
        self.assertAlmostEqual(m.project(retain=m.THRESHOLD).pricing_gain.sum(),0)
        self.assertLess(m.project(schedule="staged",growth=.01,fade=8).loc[26,"total_cm"],0)
        self.assertGreater(m.project(**m.OPTIONS["immediate_full_saving"]).loc[26,"total_cm"],0)

    def test_coverage_stress(self):
        for save,expected in [(.75,1),(1,8)]:
            positive=sum(m.project(schedule="staged",save=save,period=i,count=26)
                         .loc[26,"weekly_cm"]>=0 for i in range(9,17))
            self.assertEqual(positive,expected)


if __name__=="__main__":
    unittest.main()
