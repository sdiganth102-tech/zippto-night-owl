// Offline regression tests for all four cities and the network. Run node --test test_scenarios.js
const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("./docs/scenario.js");
const data=require("./docs/metrics.json");
const all=S.baseline(data);
function close(a,b){assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`)}
test("Unchanged waiver reproduces the historical per-order contribution at last week's volume",()=>{
  for(const city of ["All",...Object.keys(data.stores)]){
    const s=S.baseline(data,city),z=S.project({...s,cut:0});
    const row=data.cube[city+"|post|night|both"];
    close(z.week4.average,row[7]/row[0]);
    close(z.week4.orders,s.volume);
    close(z.month,4*(s.volume*row[7]/row[0]-row[8]/8));
    close(z.week4.balance,row[2]+z.month);
  }
  close(all.discount,318078.94/29343);
  assert.equal(S.project({...all,cut:0}).week4.target,5289);
  assert.equal(S.project({...all,cut:0}).monthOrders,14152);
});
test("Compound vs points, recurring vs monthly and lost orders",()=>{
  const relative=S.project({...all,retention:100});
  const points=S.project({...all,mode:"points",retention:100});
  close(relative.week4.freeRate,100*all.share*.92**4);
  close(points.week4.freeRate,100*all.share-32);
  close(points.weeks[10].freeRate,0);
  const monthly=S.project({...all,cadence:4});
  close(monthly.weeks[2].orders,all.volume);
  close(monthly.week4.orders,S.project(all).weeks[0].orders);
  const lost=S.project({...all,mode:"lost",cut:100});
  close(lost.week4.orders,all.volume*(1-all.share));
  close(lost.week4.lost,all.volume*all.share);
  assert.equal(Math.round(relative.fullyPaid),-37777);
});
test("Scenario outcomes and first dates",()=>{
  assert.equal(Math.round(S.project(all).month),-317264);
  assert.equal(Math.round(S.project({...all,cut:10}).month),-311902);
  assert.equal(S.project(all).first,null);
  for(const cut of [0,8,10,100]){
    const {breakevenGrowth}=S.project({...all,cut});
    close(S.project({...all,cut,growth:breakevenGrowth}).week4.cm,0);
  }
  assert.equal(S.project({...all,growth:2}).first,15);
  assert.equal(S.project({...all,growth:2,cut:10}).first,14);
  assert.equal(S.project({...all,growth:2,cut:10}).recovery,32);
  assert.equal(S.project(S.baseline(data,"Bengaluru")).first,6);
  assert.equal(S.label(14),"22 Feb 2027");
  assert.equal(S.label(4,true),"20 Dec 2026");
  assert.equal(S.project({...all,margin:5,rider:100}).week4.target,null);
});
test("Every combination reconciles paid, waived and lost orders and actual unit costs",()=>{
  for(const city of ["All",...Object.keys(data.stores)]){
    for(const growth of [-2,0,2,5,10]){
      const s={...S.baseline(data,city),growth};
      const grid=S.compare(s,all.retention);
      assert.equal(grid.length,32);
      if(city==="All"&&growth===0)assert.ok(grid.every(x=>x.first===null));
      for(const {patch,first,recovery} of grid){
        let balance=s.prior;
        for(const w of S.project({...s,...patch}).weeks){
          close(w.free+w.paid+w.lost,s.volume*(1+growth/100)**w.t);
          close(w.cm,(s.margin/100*(s.aov-s.discount)-s.rider-s.pack)*w.orders+w.paid*s.fee-s.stores*7*s.rent);
          balance+=w.cm;
          close(w.balance,balance);
          if(!first||first>w.t)assert.ok(w.cm<0);
          if(!recovery||recovery>w.t)assert.ok(balance<0);
        }
      }
    }
  }
});
test("Conversation recognises rates, cadence, retention, growth and city",()=>{
  const parse=q=>S.parse(q,Object.keys(data.stores));
  for(const q of ["Compare 8% and 10% weekly cuts","What if free delivery decreased every single week by 8% or 10% at the end of the month?"]){
    assert.ok(S.isScenario(q));
    assert.deepEqual(parse(q).cuts,[8,10]);
    assert.equal(parse(q).patch.cadence,1);
  }
  assert.equal(parse("What if Mumbai demand grows 2%?").patch.growth,2);
  assert.deepEqual(parse("monthly cut of 8 percentage points with 50% retention").patch,{cadence:4,mode:"points",cut:8,retention:50});
  assert.equal(parse("what if everyone pays?").patch.cut,100);
  assert.ok(parse("show all possibilities").all);
  assert.ok(parse("cut 105%").error);
  assert.ok(parse("random question").error);
});

test("Forecast reproduces the published six-month cost and network scenarios",()=>{
  const load=name=>JSON.parse(require("node:fs").readFileSync("./docs/"+name+".js","utf8").split("=").slice(1).join("=").trim().slice(0,-1));
  const cases=load("chat-data").cases;
  for(const [key,totals] of Object.entries(cases)){
    const args=key.split("|");
    if(args.length===4){
      const [cut,growth,rent,save]=args.map(Number);
      const sim=S.project({...all,cut,growth,rent,rider:save?55:58,pack:save?6:7});
      for(const [i,w] of [13,26].entries())assert.ok(Math.abs(sim.weeks[w-1].total-totals[i])<.006);
    }else if(/^staged(\d+|_no_cut)$/.test(args[0])){
      const cut=Number(args[0].slice(6))||0;
      const sim=S.project({...all,cut,growth:Number(args[1]),staged:true});
      for(const [i,w] of [13,26].entries())assert.ok(Math.abs(sim.weeks[w-1].total-totals[i])<.006,key);
      assert.equal(sim.first,totals[2]);assert.equal(sim.recovery,totals[4]);
      assert.equal(sim.weeks[3].stores,14);assert.equal(sim.weeks[4].stores,12);
    }
  }
  for(const r of load("trends").basket.cases){
    const sim=S.project({...all,cut:0,growth:r.weekly_order_rate*100,aovGrowth:r.weekly_aov_rate*100});
    for(const w of [13,26,52]){
      close(sim.weeks[w-1].aov,r[w].aov);
      close(sim.weeks[w-1].total,r[w].total_cm);
    }
  }
});
test("Forecast bot applies prices, basket growth, coverage and timeframes separately",()=>{
  const parse=q=>S.parse(q,Object.keys(data.stores));
  assert.deepEqual(parse("Try 10% weekly cuts, ₹2,000 shifts and 1% demand growth").patch,{growth:1,cut:10,rent:2000,cadence:1});
  assert.deepEqual(parse("₹55 rider, ₹6 packaging, 8% cut for six months").patch,{cut:8,rider:55,pack:6,horizon:26});
  assert.equal(parse("AOV grows by 0.5% weekly").patch.aovGrowth,.5);
  assert.equal(parse("10% cut, 14 then 12 stores").patch.staged,true);
  assert.ok(parse("0 stores").error);
  assert.ok(parse("₹9000 shifts").error);
  assert.ok(parse("AOV grows by 5%").error);
});
