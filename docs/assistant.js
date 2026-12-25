/* Responses use public aggregates. The scenario calculator handles custom fee questions. */
function createAssistant(data,ref,trends){
  const {audit:a,cases,studies}=ref, e=data.effects, stats=data.checks;
  const n=x=>x.toLocaleString("en-IN"), amount=x=>(x<0?"−":"")+"₹"+Math.abs(x).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const lakh=x=>amount(x/1e5)+" lakh";
  const cell=(w="post",band="night")=>data.cube[`All|${w}|${band}|both`];
  const night=cell(),latest=cell(16),total=cell("full","all");
  const result=(kind,body,path,label,tips=[])=>({kind,body,path,label,tips});
  const observed=body=>result("Observed",body,"results/city_week.csv","Weekly totals",["Why are nights losing money?","Night orders by week"]);
  const quality=body=>result("CSV audit",body,"results/quality.md","Cleaning audit",["How many duplicates?","How were refunds handled?","How many UTC rows?"]);
  const trial=body=>result("Completed experiment",body,"results/effects.csv","Experiment results",["Did the effect fade?","Was conversion significant?","Which tests are proposed?"]);
  const prompt=body=>result("Choose a scenario",body,"output/pdf/Night_Owl_Brief.pdf","Decision brief",["What if nothing changes?","8% cuts, ₹2,000 shifts and 1% growth"]);
  const lift=`Night orders per assigned user rose ${e.lift_pct.diff.toFixed(2)}% (95% interval +${e.lift_pct.low.toFixed(2)}% to +${e.lift_pct.high.toFixed(2)}%). Contribution before store costs fell ${amount(-e.variable_user.diff)} per assigned user.`;
  const pre=cell("pre","all"),post=cell("post","all");
  let topic="",lastCase=null;
  function reset(){topic="";lastCase=null}
  function answer(input){
    const q=input.toLowerCase().trim().replace(/(\d),(\d{3})/g,"$1$2").replace(/\bper cent\b|\bpercent\b/g,"%")
      .replace(/\b(?:experments?|expiriments?|experimants?|experimets?|expriments?)\b/g,"experiment")
      .replace(/\bcsvs\b/g,"csv").replace(/\b(eight|ten)\b/g,x=>x==="eight"?"8":"10");
    const follow=/^(?:and |how about |what about |instead |now |with |when |what if |at )/.test(q)||/^\d+(?:\.\d+)?%\??$/.test(q);
    const prior=topic;
    topic="";
    if(/\b(?:email|phone|address|password|customer id|rider id)\b/.test(q))
      return quality("This dashboard contains aggregate counts. No personal records are available in chat.");
    if(trends&&/aov|basket|average order value/.test(q)&&!/experiment|trial|control|free delivery|waiver/.test(q)){
      const b=trends.basket, [flat,down]=b.cases;
      if(/profit|break.even|breakeven|cover costs|need|pay for/.test(q)&&!/%/.test(q)){
        return result("Simulation","At 3,538 orders a week, the average basket must reach "+amount(b.target)+" to cover shifts. Continuing the 0.345% four-week rise from a "+amount(b.base)+" baseline gives "+amount(flat[52].aov)+" after a year. No weekly break-even within 52 weeks.\n\nSix-month contribution is "+lakh(flat[26].total_cm)+" at flat demand or "+lakh(down[26].total_cm)+" if orders keep declining. These scenarios hold fees and costs fixed.","results/basket_growth.json","Growth scenarios",["Did night AOV increase?","What if nothing changes?"]);
      }
      if(/night|same (?:buyers|customers)/.test(q)&&/grow|increas|ris|same (?:buyers|customers)/.test(q)&&!/%|by week|by city|daily|week \d/.test(q)){
        const [a,z]=trends.data["night-28"];
        return result("Observed","Night AOV moved from "+amount(a.aov)+" to "+amount(z.aov)+" across four-week halves. The 95% interval for the change spans "+trends.interval.map(amount).join(" to ")+". Among "+n(trends.same.count)+" returning buyers, spend per order changed by "+amount(trends.same.delta)+". This is weak evidence for sustained growth.","results/basket_growth.json","Basket analysis",["Will AOV growth cover costs?","Night orders by week"]);
      }
    }
    if(/duplicat|dedup/.test(q))return quality(`Removed ${n(a.duplicates)} duplicate order events. ${n(a.exact_copies)} were identical copies. The other ${n(a.duplicates-a.exact_copies)} matched after normalizing city and time. We kept one row per event ID.`);
    if(/\butc\b|time ?zone|mixed timestamps|\bist\b.*convert/.test(q))return quality(`Converted ${n(a.utc)} UTC timestamps to IST. This changed the calendar date for ${n(a.date_changes)} records and the day/night classification for ${n(a.band_changes)}. Night runs from midnight to just before 04:00 IST.`);
    if(/spell|city (?:alias|clean|correction)|city names/.test(q))return quality(`Standardized ${n(a.city_edits)} rows across ${a.raw_cities} city spellings using each store’s city.`);
    if(/missing (?:fields?|data|values?|times?)|blank|empty fields/.test(q))return quality(`Kept ${n(a.blank_promos)} optional blank promo codes. All ${n(a.blank_delivery_times)} missing durations were on non-delivery events. Every retained delivery has a valid duration and promise.`);
    if(/refund/.test(q)&&/clean|negative|handl|attach|row|process|raw|deduct/.test(q))return quality(`${n(a.raw_refunds)} negative events became ${n(a.refunds)} unique refunds. Match the original delivery ID, customer and store, then deduct the refund once for net GMV. Keep the original order time.`);
    if(/test (?:orders?|rows?|events?)|cancel|cleaning|how.*clean|raw (?:rows?|events?|orders?)|removed rows|exclusions/.test(q))
      return quality(`Started with ${n(a.raw_orders)} order events. Removed ${n(a.duplicates)} duplicates, ${n(a.tests)} test rows and ${n(a.cancelled)} cancellations in sequence. Linked ${n(a.refunds)} refunds to purchases, leaving ${n(total[0])} deliveries.\nRaw flags overlap. There were ${n(a.raw_tests)} test flags and ${n(a.raw_cancelled)} cancellations before cleaning.`);
    if(/\bcsv\b|data quality|data status|validat|dataset|cleaned (?:rows|orders)|files? checked|data source|data available/.test(q)){
      const files=Object.entries(a.files).map(([key,[raw,clean]])=>`${key}.csv    ${n(raw)} → ${n(clean)}`);
      return quality(`All ${files.length} files passed the independent check for Zippto v1.1. The data cover 3 Aug to 22 Nov 2026 IST.\n\nRaw rows → checked rows\n${files.join("\n")}\n\n${n(total[0])} delivered orders across 16 weeks. Refunds are linked to the original deliveries.`);
    }
    const experiment=/experiment|\ba\/b\b|trial|pilot|\btests?\b|learn.*free delivery|impact of free delivery/.test(q);
    const future=/future|planned|propos|next|should|could|recommend|upcoming|yet to|plan to/.test(q);
    if(experiment&&/\brunning\b|currently active|in progress/.test(q)){
      const running=studies.filter(s=>s.status==="Running");
      return result("Experiment status",running.length?running.map(s=>s.name+"\n"+s.summary).join("\n\n"):"No experiment is marked as running in the saved records. The fee trial ended on 22 Nov 2026. The next tests are proposals.","output/pdf/Zippto_Night_Owl.pdf","Project report",["Which tests are proposed?"]);
    }
    const direct=studies.find(s=>[s.name,...s.keywords].some(t=>q.includes(t.toLowerCase())));
    if(direct&&(!future||direct.status!=="Completed")&&!/\d+%|what if|lift|conversion|significan|interval|aov|margin|novelty|fade/.test(q))
      return result(direct.status+" experiment",direct.name+"\n"+direct.summary+(direct===studies[0]?"\n"+lift:""),direct.source,"Study evidence");
    if((experiment&&future)||/what (?:should we|to) test|what.s next|next steps?|what about (?:future|planned|proposed)/.test(q)){
      topic="trial";
      const plans=studies.filter(s=>s.status==="Proposed");
      return result("Proposed tests",plans.map((s,i)=>`${i+1}. ${s.name}\n${s.summary}`).join("\n\n")+"\n\nThese tests have no observed results yet.","output/pdf/Zippto_Night_Owl.pdf","Pilot plan",["What experiments have we run?","What if nothing changes?"]);
    }
    const trialFollow=prior==="trial"&&/^(and |what about |how about |did |was |how many |what was )/.test(q);
    if(experiment||trialFollow||/lift|conversion|significan|novelty|effect fade|confidence interval|randomi[sz]|sample ratio|p.value|orders per assigned|free delivery work|fee waiver work/.test(q)){
      topic="trial";
      if(/randomi[sz]|sample ratio|balance|assignments?|group sizes?|how many (?:people|users)/.test(q))
        return result("Randomization check",`${n(stats.free_n)} assigned free night delivery and ${n(stats.control_n)} assigned ₹25. The 50:50 split check gave p = ${stats.srm_p.toFixed(3)} and city mix p = ${stats.city_p.toFixed(3)}. Small pre-launch activity and tenure imbalances remained. Adjustment left the main conclusions similar.`,"results/balance.csv","Balance tests");
      if(/fade|novelty|decay|over time|wear off|wore off/.test(q))
        return trial(`The weekly advantage fell ${(100*(1-e.last_four.diff/e.first_four.diff)).toFixed(0)}%. Free delivery added ${e.first_four.diff.toFixed(4)} night orders per assigned user per week in weeks 9–12 and ${e.last_four.diff.toFixed(4)} in weeks 13–16. The decline is consistent with novelty wearing off. It does not establish why it happened.`);
      const w=q.match(/\b(?:week\s*|w)(\d+)\b/);
      const metric=w?[data.weeks[w[1]],"Night orders per assigned user in week "+w[1],4]:
        /conversion/.test(q)?[e.conversion_pp,"Night conversion (%)",2]:
        /aov|basket|order value/.test(q)?[e.aov,"Average order value (₹)",2]:
        /daytime|day orders/.test(q)?[e.day_orders,"Day orders per assigned user",3]:
        /orders per buyer/.test(q)?[e.orders_buyer,"Orders per night buyer",3]:
        /margin|contribution|profit/.test(q)?(/per order/.test(q)?[e.allocated_order,"Allocated contribution per order (₹)",2]:
        [e.variable_user,"Night contribution per user before stores (₹)",2]):
        /frequency|orders per (assigned )?user/.test(q)?[e.orders_user,"Night orders per assigned user",4]:null;
      if(metric){
        const [r,name,d]=metric;
        if(!r)return trial("Night delivery was tested in weeks 9 to 16. Choose a week in that range.");
        const unit=r===e.conversion_pp?" percentage points":"";
        return result("Completed experiment",`${name}\nControl  ${r.control.toFixed(d)}     Free  ${r.free.toFixed(d)}\nDifference  ${r.diff.toFixed(d)}${unit} (95% interval ${r.low.toFixed(d)} to ${r.high.toFixed(d)}, p ${r.p<.001?"< 0.001":"= "+r.p.toFixed(3)}).\n${r.p<.05?"The interval excludes zero.":"The difference is inconclusive."} Across all cities.`,w?"results/weekly.csv":"results/effects.csv","Experiment results",["Did the effect fade?","Which tests are proposed?"]);
      }
      const done=studies.filter(s=>s.status==="Completed"||s.status==="Running");
      return trial(done.map(s=>`${s.name} · ${s.status}\n${s.summary}`+(s===studies[0]?"\n"+lift:"")).join("\n\n")+"\n\nStore changes and future growth are simulations.");
    }
    if(/current status|current situation|where (?:are|do) we|how (?:are we|is .*doing)|latest (?:status|figures|performance)|summari[sz]e|business status|how.s business|overview|what.s happening|night orders making money/.test(q)){
      return observed(`Across all cities, 28 Sep to 22 Nov 2026\n${n(night[0])} night deliveries • ${lakh(night[2])} contribution • ${amount(night[2]/night[0])} per order.\n\nLast observed week, 16–22 Nov\n${n(latest[0])} night orders and ${amount(latest[2])} contribution. Night volume fell ${(100*(1-latest[0]/cell(9)[0])).toFixed(2)}% from launch week. The dataset ends on 22 Nov.`);
    }
    if(/why.*(?:los|burn|negative)|unit economics|cost breakdown|how.*margin.*calculat|why.*unprofitable/.test(q))
      return observed(`Night orders earned ${amount(night[7]/night[0])} each before stores. The ₹2,300 nightly cost per store added ${amount(night[8]/night[0])} per order across 896 shifts, leaving ${amount(night[2]/night[0])}.\n\nThe revenue rule takes 22% of the discounted basket and adds collected fees. A night delivery costs ₹58 for the rider and ₹7 for packaging before stores.`);
    if(/before.*after|after.*before|day orders.*(?:increas|grow)|(?:growth|increas).*since launch/.test(q)&&!/%/.test(q))
      return observed(`Across two eight-week windows, deliveries rose from ${n(pre[0])} to ${n(post[0])}. Day orders alone rose ${(100*(cell("post","day")[0]/pre[0]-1)).toFixed(2)}%. All-hours contribution changed from ${lakh(pre[2])} to ${lakh(post[2])}. The launch itself was not randomized.`);
    if(/simulations? (?:have|did|were)|which simulations|what (?:are|were) the scenarios|what.*simulat.*run/.test(q))
      return result("Simulations","The 550 all-store cases combine 11 waiver policies, five demand paths, five shift costs and two delivery-cost assumptions. The report also tests 14 then 12 stores. These are estimates of future contribution.","results/operating_cases.csv","Operating cases",["What if nothing changes?","Compare 6% to 15% over six months"]);
    const scope=/nothing changes|no changes?|unchanged (?:policy|policies|fees|plan)|status quo|as is|same as now|no action/.test(q);
    const horizon=/six months?|6 months?|quarter|13 weeks?|26 weeks?|half.year/.test(q);
    const staged=/14 (?:then|to) 12|fewer (?:night )?stores|staged/.test(q);
    const chatFollow=prior==="case"&&follow&&/%|demand|growth|shift|₹|break.?even|recover|costs|profit/.test(q);
    if(scope||horizon||staged||chatFollow||/6%?\s*(?:to|through|-)\s*15%|(?:₹|rs\.?\s*)\s*\d+.*(?:shift|saving)|(?:shift|store cost).*\d|\b(?:12|14) stores\b/.test(q)){
      if(Object.keys(data.stores).some(k=>q.includes(k.toLowerCase()))||/mumbai|bombay|bangalore|gurgaon/.test(q))return prompt("Saved quarter and six-month scenarios are network-wide. Use Forecast to model individual cities.");
      return simulate(q,scope,staged,chatFollow);
    }
    return null;
  }
  function simulate(q,scope,staged,follow){
    const growth=q.match(/([+-]?\d+(?:\.\d+)?)\s*%\s*(?:weekly )?(?:demand |volume )?(?:growth|increase|decline|drop)/)||
      q.match(/(?:grow\w*|demand (?:up|down|falls?|drops?))\s*(?:by |of |at )?([+-]?\d+(?:\.\d+)?)\s*%/);
    const other=q.replace(growth?.[0]||""," ");
    const cuts=Array.from(other.matchAll(/(\d+(?:\.\d+)?)\s*%/g),m=>+m[1]);
    const range=/6%?\s*(?:to|through|-)\s*15%/.test(other);
    const cost=q.match(/(?:₹\s*|rs\.?\s*|shift(?:s| cost)? (?:to |at )?|store cost (?:to |at )?)(\d{3,})/)||q.match(/(\d{3,})\s*(?:per )?(?:shift|store)/);
    const save=q.match(/(?:₹|save |saving )(\d{1,2})\b/);
    const curr=follow&&!scope?{...lastCase}:{cut:0,g:0,cost:2300,save:0,staged:false};
    if(growth)curr.g=+growth[1]*(/down|fall|decline|drop/.test(growth[0])?-1:1);
    if(/flat|no growth/.test(q))curr.g=0;
    if(cost)curr.cost=+cost[1];
    if(save)curr.save=+save[1];
    if(staged)curr.staged=true;
    if(/16 stores|all stores/.test(q))curr.staged=false;
    if(/monthly|every four weeks|percentage point|retention|\bpp\b|every 4 weeks|\b(?:rider|packaging)\b|daily|(?:day|daytime) orders/.test(q)||
      (curr.staged&&(curr.cost!==2300||curr.save))||(/\b(?:12|14) stores/.test(q)&&!staged)||
      /(?:cut|reduce|lower|save)\D{0,10}(?:shift|store) costs?.*%/.test(q)&&!cost||
      /(?:^|\s)-\d+%/.test(other)||
      /(?:₹|rs\.?\s*)/.test(q)&&!cost&&!save)
      return prompt("The saved cases use weekly relative cuts and 87.1% retention. Choose all stores with a shift cost, or 14 then 12 stores at the original cost. Start a request with 'Run' for custom inputs.");
    const rates=range?Array.from({length:10},(_,i)=>i+6):cuts.length?cuts:[curr.cut];
    function lookup(cut){
      return cases[curr.staged?`${cut?"staged"+cut:"staged_no_cut"}|${curr.g}`:`${cut}|${curr.g}|${curr.cost}|${curr.save}`];
    }
    if(!rates.every(lookup))return prompt("Choose a weekly cut of 0% or 6–15%, demand growth of −1.5%, 0%, 0.5%, 1% or 2%, and a shift cost of ₹1,700, ₹1,800, ₹2,000, ₹2,100 or ₹2,300. Optional savings are ₹4 per order.");
    const schedule=curr.staged?"14 then 12 stores, 75% shift savings, 80% transfer at ₹5 extra":`16 stores at ₹${n(curr.cost)} per night`+(curr.save?`, ₹${curr.save} saved per order`:"");
    const description=`All cities  •  ${curr.g}% weekly demand growth\n${schedule}.${rates.some(Boolean)?" Assume 87.1% of displaced orders stay.":""}`;
    let body=description+"\n\n"+rates.map(cut=>{
      const [qtr,half]=lookup(cut);
      return `${cut}% weekly cut    13w  ${lakh(qtr)}    26w  ${lakh(half)}`;
    }).join("\n");
    if(rates.length===1){
      const [, ,first,forecast,full]=lookup(rates[0]);
      const week=v=>v?`week ${v}`:"not within 52 weeks";
      body+=`\n\nFirst week covering costs · ${week(first)}\nForecast losses recovered · ${week(forecast)}\nIncluding launch losses · ${week(full)}`;
      topic="case";lastCase={...curr,cut:rates[0]};
    }
    body+="\nForecast starts 23 Nov 2026. Period totals exclude launch losses.";
    return result("Simulation",body,curr.staged?"results/outlook_cases.csv":"results/operating_cases.csv","Scenario calculations",curr.cost===2000?["What if nothing changes?","And save ₹4 per order?"]:["Compare 6% to 15% over six months","8% cuts, ₹2,000 shifts and 1% growth"]);
  }
  return {answer,reset};
}
if(typeof module!=="undefined")module.exports=createAssistant;
