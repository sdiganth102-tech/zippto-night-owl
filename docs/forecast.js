/* A shared, local scenario model drives both chat entry points and the charts. */
function createForecast(data) {
  const S=Scenario;
  const defaults=city=>S.baseline(data,city);
  let state=defaults("All"), more=[], chartMode="cm", focus=4, lastChat=false, chosen="waiver";
  const basketRate=trends.basket.cases[0].weekly_aov_rate*100;
  const presets={
    baseline:["No changes","Keep today’s fees and costs",{cut:0}],
    waiver:["Fee waiver","Cut waivers 8% weekly",{cut:8}],
    basket:["AOV growth","Continue the observed pace",{cut:0,aovGrowth:basketRate,horizon:52}],
    shifts:["Lower shift cost","₹2,000 shifts · 8% cut",{rent:2000,cut:8}],
    staged:["Fewer stores","14 then 12 · 10% cut",{cut:10,staged:true}],
    combined:["Combined plan","Lower costs · 1% growth",{cut:8,rent:2000,rider:55,pack:6,growth:1}]
  };
  const whole=x=>(x<0?"−":"")+"₹"+int(Math.abs(x));
  const sign=x=>x<0?"neg":"pos";
  const titleCity=()=>state.city==="All"?"All cities":state.city;
  const milestone=t=>`Week ${t} · ${S.label(t)}`;
  const unit=(v,prec=1)=>+v.toFixed(prec);
  const cutLabel=(cut=state.cut)=>`${cut}${state.mode==="points"?" pp":"%"}`;
  const cadence=()=>state.cadence===1?"each week":"every four weeks";
  function hurdle(sim){
    if(sim.breakevenGrowth===null)return "The week 4 unit contribution is nonpositive. More volume alone cannot cover store costs.";
    return sim.breakevenGrowth>0?`To cover costs in week 4, underlying demand would need to grow ${pct(sim.breakevenGrowth)} per week.`:
      "At flat underlying demand, week 4 would cover store costs.";
  }
  const controls=[
    ["cut","Cut in free delivery",0,100,.1,"%"],
    ["retention","Orders kept when fee returns",0,100,.1,"%"],
    ["growth","Weekly demand growth",-10,10,.1,"%"],
    ["fee","Fee on paid orders",0,60,1,"₹"],
    ["aov","Basket value",150,950,1,"₹"],
    ["discount","Discount",0,100,1,"₹"],
    ["margin","Goods margin",5,40,.5,"%"],
    ["rider","Rider per order",20,100,1,"₹"],
    ["pack","Packaging per order",0,30,1,"₹"],
    ["rent","Store per night",0,5000,25,"₹"],
    ["stores","Active stores",1,32,1,""],
    ["aovGrowth","Weekly AOV growth",-3,3,.001,"%"]
  ];
  const slider=([id,l,min,max,step])=>`<label class="slider"><span>${l}<output id="v-${id}"></output></span><input type="range" min="${min}" max="${max}" step="${step}" id="f-${id}"></label>`;
  const legacy=$("plan").innerHTML;
  $("plan").innerHTML=`
  <div class="title ftitle"><div><span class="kicker">NIGHT SERVICE  /  SCENARIOS FROM 23 NOV 2026</span>
    <h1>Run a forecast</h1></div>
    <div class="choices" id="f-view"><button id="f-run-mode">Run scenarios</button><button id="f-history-mode">Explore study data</button></div>
  </div>
  <article id="scenario-chat">
    <div class="title"><h2>Ask the bot to run a test</h2><div class="fopts"><button class="link" id="grid-jump">Compare cuts ↓</button><button class="link" id="f-clear">Clear chat</button></div></div>
    <div id="f-messages" aria-live="polite"></div>
    <form id="f-ask"><input id="f-question" aria-label="Forecast question" required maxlength="260" placeholder="Try ₹2,000 shifts and 1% growth"><button>Run ↗</button></form>
    <div id="f-prompts" class="samples"></div>
  </article>
  <div id="f-history" hidden></div>
  <div id="f-simulator">
  <article id="f-all-plans" hidden></article>
  <div id="f-presets">${Object.entries(presets).map(([key,[title,caption]])=>`<button data-preset="${key}"><b>${title}</b><span>${caption}</span></button>`).join("")}</div>
  <div class="title ftitle"><h2 id="f-active">Scenario results</h2>
    <div class="fopts"><select id="f-city" aria-label="Forecast city">${["All",...Object.keys(data.stores)].map(p=>opt(p,p==="All"?"All cities":p)).join("")}</select>
    <select id="f-horizon" aria-label="Weeks shown">${S.horizons.map(w=>opt(w,w+" weeks")).join("")}</select>
    <button class="subtle" id="f-reset">Reset ↺</button></div>
  </div>
  <div id="f-tiles"></div>
  <div id="f-periods" aria-live="polite"></div>
  <div class="flayout">
    <article id="f-controls"><h2>Assumptions</h2>
      <div class="choices" id="f-cuts">${[0,6,7,8,9,10,11,12,13,14,15,100].map(n=>`<button data-cut="${n}">${n}%</button>`).join("")}</div>
      <label>How to reduce free delivery<select id="f-mode">
        <option value="relative">Cut remaining free share (%)</option><option value="points">Subtract percentage points</option>
        <option value="lost">Lose affected orders entirely</option>
      </select></label>
      <label>Timing<select id="f-cadence"><option value="1">Every week</option><option value="4">Every 4 weeks</option></select></label>
      ${controls.slice(0,2).map(slider).join("")}
      <div class="note" id="f-proxy"></div>
      ${slider(controls[2])}
      <div class="choices" id="f-growth-presets">${[-1.5,0,.5,1,2].map(v=>`<button data-growth="${v}">${v>0?"+":""}${v}%</button>`).join("")}</div>
      ${slider(controls.at(-1))}
      <label>Store coverage<select id="f-coverage"><option value="fixed">Fixed store count</option><option value="staged">14 stores, then 12 in week 5</option></select></label>
      <p id="f-routing" class="note" hidden>75% of paused shift costs saved. Transfer 80% of affected orders at ₹5 extra each.</p>
      <details id="f-costs"><summary>Unit costs, prices &amp; stores</summary>${controls.slice(3,-1).map(slider).join("")}
      <p class="note">Changing fees or store count does not automatically change demand. Adjust growth and retention to model that response.</p></details>
    </article>
    <article id="f-graph">
      <div class="choices" id="f-modes"><button data-chart="cm">Weekly margin</button><button data-chart="orders">Demand</button><button data-chart="balance">Recovery</button></div>
      <div id="f-legend"></div>
      <div id="f-plot"></div>
      <div id="f-detail"></div>
      <label class="slider" id="f-focus-wrap"><span>Inspect a week<output id="focus-label"></output></span><input type="range" id="f-focus" min="1" step="1"></label>
      <div class="note" id="f-explain"></div>
    </article>
  </div>
  <article><div class="title"><h2>First four weeks</h2><span class="note">23 Nov – 20 Dec 2026</span></div>
    <div id="f-comparison" class="scroll"></div>
    <p class="note">Select a cut to update the charts. Changes use the same growth, retention and cost assumptions as the no-cut scenario. Week 1 begins on 23 November.</p>
  </article>
  <article id="f-grid">
    <div class="title"><h2>Compare all scenarios</h2><button id="grid-export" class="subtle">Export all ↓</button></div>
    <p class="note">The same cut can lead to very different results. Each row keeps the current city, growth and costs. Choose a result to load it into the charts.</p>
    <div class="fopts"><label>Measure<select id="grid-metric"><option value="month">4-week contribution</option><option value="week4">Week 4 contribution</option><option value="monthOrders">4-week deliveries</option><option value="first">First break-even week</option><option value="recovery">Recovery week</option></select></label>
    <label>Weekly demand growth<select id="grid-growth"></select></label></div>
    <div id="grid-table" class="scroll"></div><p id="grid-note" class="note"></p>
  </article>
  <details><summary>Weekly numbers and download</summary><div id="f-table" class="scroll"></div><button class="subtle" id="f-csv">Download projection ↓</button></details>
  <details><summary>How the forecast works</summary>
    <p id="f-baseline"></p>
    <p>We apply growth to last week’s volume before reducing free delivery. The default cut compounds on the remaining eligible share. A percentage-point cut removes a fixed share of potential orders until it reaches zero. Monthly cuts first apply in week 4 and repeat every fourth week.</p>
    <p>Of the orders losing a waiver, only the retained share pays the fee. The rest disappear. Original paying orders stay paid. The displayed free share uses completed orders, so it can differ from eligibility. The starting retention proxy divides control orders per assigned user by free orders per assigned user across all cities. It describes group averages, not observed switching behavior.</p>
    <p>Weekly contribution equals 22% of discounted GMV at the default margin plus actual fees, less rider, packaging and seven nights of store costs. Break-even means the first nonnegative week. Recovery includes the original eight weeks of night losses and all subsequent results. Both search 52 weeks regardless of chart length. Dates refer to week starts.</p>
    <p>These are scenarios. Capacity, basket size, unit costs and competition can change. Long-run growth compounds and may be unrealistic. The shaded demand range replays historical extremes under the selected assumptions. It is not a statistical confidence interval. Calculations use unrounded expected order counts.</p>
  </details>
  <details id="base-forecast"><summary>Original four-week demand forecast and backtest · all cities</summary>${legacy}</details></div>`;

  const explore=buildExperiments(data,trends,chatData);
  function view(history){
    $("f-history").hidden=!history;
    $("f-simulator").hidden=history;
    $("f-run-mode").setAttribute("aria-pressed",!history);
    $("f-history-mode").setAttribute("aria-pressed",history);
  }
  $("f-run-mode").onclick=()=>view(false);
  $("f-history-mode").onclick=()=>view(true);
  view(false);

  function sync(){
    $("f-active").textContent=chosen?presets[chosen][0]:"Custom scenario";
    $("f-coverage").value=state.staged?"staged":"fixed";
    $("f-coverage").disabled=state.city!=="All";
    $("f-routing").hidden=!state.staged;
    document.querySelectorAll("[data-preset]").forEach(btn=>btn.setAttribute("aria-pressed",btn.dataset.preset===chosen));
    for(const id of ["city","horizon","mode","cadence"])$("f-"+id).value=state[id];
    for(const [key,,, , ,suffix] of controls){
      let v=state[key];
      if(key==="retention"&&state.mode==="lost")v=0;
      const input=$("f-"+key);
      input.value=v;
      input.disabled=(key==="retention"&&state.mode==="lost")||(key==="stores"&&state.staged);
      $("v-"+key).textContent=key==="stores"&&state.staged?"14 → 12":suffix==="₹"?money(v):unit(v,key==="aovGrowth"||key==="growth"?3:1)+(key==="cut"&&state.mode==="points"?" pp":suffix);
    }
    $("f-proxy").textContent=state.mode==="lost"?"All displaced orders are lost.":"87.1% is an experiment-based proxy. Try 100% for full retention.";
    document.querySelectorAll("[data-cut]").forEach(b=>{
      b.textContent=cutLabel(+b.dataset.cut);
      b.setAttribute("aria-pressed",+b.dataset.cut===state.cut);
    });
    document.querySelectorAll("[data-growth]").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.growth===state.growth));
    document.querySelectorAll("[data-chart]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.chart===chartMode));
    focus=Math.min(state.horizon,focus);
    $("f-focus").max=state.horizon;
    $("f-focus").value=focus;
  }

  function chart(sim,base){
    const N=state.horizon,rows=sim.weeks.slice(0,N),hist=chartMode==="orders"?state.history:[];
    const W=Math.max(440,$("f-graph").clientWidth-42), H=255;
    const begin=hist.length,left=72,right=W-18;
    const x=i=>chartMode==="cm"?left+(right-left)*(i+.5)/N:left+(right-left)*(i+begin)/(N+begin-1);
    const current=rows.map(w=>w[chartMode]);
    const ref=chartMode==="orders"?rows.map(w=>w.target):base.weeks.slice(0,N).map(w=>w[chartMode]);
    const vals=[0,...hist,...current,...ref.filter(v=>v!==null)];
    if(begin)vals.push(...rows.map(w=>w.high));
    const hi=Math.max(...vals),lo=Math.min(...vals);
    const y=v=>18+193*(hi-v)/(hi-lo||1);
    const point=(i,v)=>x(i)+","+y(v);
    const path=(arr,offset,col,dash="")=>`<polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="${dash}" points="${arr.map((v,i)=>point(i+offset,v)).join(" ")}"/>`;
    const text=(xx,yy,t,anchor="middle")=>`<text x="${xx}" y="${yy}" text-anchor="${anchor}" fill="#466470" font-size="11">${t}</text>`;
    const fmt=v=>(v<0?"−":"")+(begin?"":"₹")+(Math.abs(v)>=1e7?unit(Math.abs(v)/1e7)+"Cr":Math.abs(v)>=1e5?unit(Math.abs(v)/1e5)+"L":int(Math.abs(v)));
    let svg="";
    for(let j=0;j<=4;j++){
      const v=lo+(hi-lo)*j/4;
      svg+=`<path stroke="#e1e9e9" d="M${left} ${y(v)}H${right}"/>`+text(left-8,y(v)+4,fmt(v),"end");
    }
    if(begin){
      svg+=`<polygon fill="#d4f2ea" points="${rows.map((w,i)=>point(i,w.high)).concat(rows.map((w,i)=>point(i,w.low)).reverse()).join(" ")}"/>`;
      svg+=path(hist,-begin,"#354c69")+path([hist.at(-1),current[0]],-1,"#008474","3 4");
      svg+=text(x(-8),237,"W9");
      if(x(0)-x(-1)>29)svg+=text(x(-1),237,"W16");
      svg+=`<path stroke="#91a5a7" stroke-dasharray="3 5" d="M${(x(-1)+x(0))/2} 15V216"/>`;
    }
    svg+=`<path stroke="#627d86" d="M${left} ${y(0)}H${right}"/>`;
    if(chartMode==="cm"){
      const bw=(right-left)/N*.67;
      svg+=current.map((v,i)=>`<rect x="${x(i)-bw/2}" y="${Math.min(y(0),y(v))}" width="${bw}" height="${Math.abs(y(v)-y(0))}" fill="${v<0?"#d8674a":"#138876"}" rx="2"/>`).join("");
    }else svg+=path(current,0,"#007a6a");
    if(ref.every(v=>v!==null))svg+=path(ref,0,begin?"#b74729":"#4e607a","6 4");
    const marker=chartMode==="balance"?sim.recovery:sim.first;
    if(marker&&marker<=N)svg+=`<circle cx="${x(marker-1)}" cy="${y(current[marker-1])}" r="6" stroke="#895c04" fill="#f8cd54"/>`;
    const ticks=Math.max(2,Math.min(N,Math.floor((right-x(0))/53)));
    for(let j=0;j<ticks;j++){
      const i=Math.round((N-1)*j/(ticks-1));
      svg+=text(x(i),237,"+"+(i+1));
    }
    svg+=`<g id="f-cursor"><path stroke="#153f54" stroke-width="1" stroke-dasharray="2 3" d="M0 9V218"/><circle r="4.5" fill="#102937" stroke="white" stroke-width="1.5"/></g>`;
    const plot=$("f-plot");
    plot.innerHTML=`<svg role="img" aria-label="Projection for ${N} weeks. Use the slider below for values." viewBox="0 0 ${W} ${H}">${svg}</svg>`;
    const legend=begin?[["#354c69","Actual"],["#007a6a","Projected"],["#b74729","Break-even orders"],["#bae6db","Historical range"]]:
      chartMode==="balance"?[["#007a6a","Balance including prior losses"],["#4e607a","No cut"]]:[["#d8674a","Loss"],["#138876","Gain"],["#4e607a","No cut"]];
    if(marker&&marker<=N)legend.push(["#edba34",chartMode==="balance"?"Recovered":"Break-even"]);
    $("f-legend").innerHTML=legend.map(([color,name])=>`<span><i style="background:${color}"></i>${name}</span>`).join("");
    function inspect(t){
      focus=t;
      const w=rows[t-1];
      $("f-focus").value=t;
      $("focus-label").textContent="Week "+t+" · "+S.label(t);
      $("f-cursor").setAttribute("transform","translate("+x(t-1)+" 0)");
      $("f-cursor").lastChild.setAttribute("cy",y(current[t-1]));
      const readout=chartMode==="orders"?[["Orders",int(w.orders)],["Break-even",w.target==null?"Unavailable":int(w.target)],["Waived",pct(w.freeRate)]]:
        chartMode==="balance"?[["Balance",whole(w.balance)],["No cut",whole(base.weeks[t-1].balance)],["This week",whole(w.cm)]]:
        [["Weekly contribution",whole(w.cm)],["Paid orders",int(w.paid)],["Free orders",int(w.free)]];
      $("f-detail").innerHTML=readout.map(([l,v])=>`<div><span>${l}</span><b>${v}</b></div>`).join("");
    }
    plot.onpointermove=plot.onclick=e=>{
      const r=plot.firstChild.getBoundingClientRect();
      const i=Math.round(((e.clientX-r.left)*W/r.width-x(0))/(x(1)-x(0)));
      if(i>=0&&i<N)inspect(i+1);
    };
    $("f-focus").oninput=e=>inspect(+e.target.value);
    inspect(focus);
    $("f-explain").textContent=begin?"W9–W16 are actuals. +1 is the first projection. "+(ref.some(v=>v===null)?"Break-even line unavailable because unit contribution is nonpositive in some weeks.":"Shading replays the lowest and highest observed weeks, not a confidence interval."):
      chartMode==="balance"?"The balance starts at "+whole(state.prior)+" from the first eight weeks of night service. Recovery includes any new losses.":
      "The dashed line holds the fee waiver unchanged. Positive bars cover all scheduled store shifts. The figures are contribution after listed costs.";
  }

  function renderPlan(){
    sync();
    $("f-all-plans").hidden=true;
    const sim=S.project(state),base=S.project({...state,cut:0});
    const change=sim.month-base.month;
    const end=sim.weeks[state.horizon-1];
    const unchanged=S.project({...defaults(state.city),cut:0}).weeks[state.horizon-1];
    const gap=end.total-unchanged.total;
    $("f-periods").innerHTML=`<div><span>${state.horizon}-week contribution</span><b>${whole(end.total)}</b></div><div><span>vs unchanged operations¹</span><b>${gap>0?"+":""}${whole(gap)}</b></div><div><span>Week ${state.horizon} orders</span><b>${int(end.orders)}</b></div><div><span>Week ${state.horizon} AOV</span><b>${money(end.aov)}</b></div>`;
    const kpi=(name,t)=>tile(name,t?"Week "+t:"Not reached",t?S.label(t):"Within 52 projected weeks",t?"pos":"");
    $("f-tiles").innerHTML=tile("4-week contribution",whole(sim.month),"23 Nov – 20 Dec 2026",sign(sim.month),"hero")+
      tile("Change vs no cut",(change>0?"+":"")+whole(change),"First four weeks",sign(change))+
      kpi("Weekly break-even",sim.first)+kpi("Cumulative recovery",sim.recovery);
    $("f-baseline").textContent=`${titleCity()} starts with ${int(state.volume)} weekly orders from week 16. The baseline uses eight weeks of night sales for the basket, costs and initial free share (${pct(state.share*100)}). The standard fee was ₹25. Prior contribution was ${whole(state.prior)}.`;
    $("f-policy").textContent=`${titleCity()} · ${cutLabel()} cut ${cadence()} · ${unit(sim.retention*100)}% retained · weekly growth ${unit(state.growth,3)}% orders and ${unit(state.aovGrowth,3)}% AOV · ${state.staged?"14 → 12":state.stores} stores · ₹${int(state.rent)}/shift · ₹${state.rider} rider + ₹${state.pack} packaging. ¹ Original fees, costs and flat demand.`;
    const compare=[...new Set([0,8,10,state.cut,...more])].sort((a,b)=>a-b);
    $("f-comparison").innerHTML=tab(["Cut","Free in week 4","Orders · 4 weeks","Week 4 margin","4-week total","vs no cut","First break-even"],compare.map(cut=>{
      const x=S.project({...state,cut});
      return [`<button class="link" data-choice="${cut}" aria-pressed="${state.cut===cut}">${cutLabel(cut)}</button>`,pct(x.week4.freeRate),int(x.monthOrders),whole(x.week4.cm),whole(x.month),whole(x.month-base.month),x.first?milestone(x.first):"Not in 52 weeks"];
    }));
    $("f-comparison").querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>{more=[];update({cut:+b.dataset.choice})});
    $("f-ceiling").textContent=`${hurdle(sim)} At ${int(state.volume)} deliveries per week, charging ${money(state.fee)} on every order with no lost demand would give ${whole(sim.fullyPaid)} per week after ${whole(sim.fixed)} in store costs.${sim.fullyPaid<0?" Ending free delivery alone would still leave a loss at that volume.":""}`;
    if(state.staged||state.aovGrowth)$("f-ceiling").textContent=hurdle(sim)+" Projected week 4 shifts cost "+whole(sim.fixed)+". "+(state.staged?"The pilot pauses two more stores from week 5.":"Weekly basket growth compounds from week 1.");
    const heads=["Week of","Orders","Free","Paid","Lost","Free share (%)","Break-even orders","Contribution (₹)","Balance incl. launch (₹)","Weekly AOV (₹)","Open stores","Shift costs (₹)"];
    const shown=sim.weeks.slice(0,state.horizon);
    $("f-table").innerHTML=tab(heads,shown.map(w=>[S.label(w.t),int(w.orders),int(w.free),int(w.paid),int(w.lost),unit(w.freeRate,2),w.target==null?"—":int(w.target),money(w.cm),money(w.balance),money(w.aov),w.stores,money(w.fixed)]));
    $("f-csv").onclick=()=>{
      const config=["City","Cut (%) or pp","Rule","Cadence (weeks)","Retention (%)","Growth (%)","Fee","AOV","Discount","Goods margin (%)","Rider","Pack","Store cost","Stores"];
      const settings=[state.city,state.cut,state.mode,state.cadence,sim.retention*100,state.growth,state.fee,state.aov,state.discount,state.margin,state.rider,state.pack,state.rent,state.stores];
      const lines=[[...heads,...config,"AOV growth %","Staged coverage"],...shown.map(w=>[S.label(w.t),...[w.orders,w.free,w.paid,w.lost,w.freeRate].map(v=>v.toFixed(3)),w.target??"",w.cm.toFixed(2),w.balance.toFixed(2),w.aov.toFixed(2),w.stores,w.fixed,...settings,state.aovGrowth,state.staged])];
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+lines.map(r=>r.join(",")).join("\r\n")],{type:"text/csv"}));
      a.download="night-forecast-"+state.city+"-"+state.cut+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    renderMatrix();
    chart(sim,base);
  }

  const proxy=defaults("All").retention;
  const rates=()=>[...new Set([8,10,state.cut,...more].filter(v=>v>0))].sort((a,b)=>a-b);
  function gridSummary(grid){
    const count=grid.filter(x=>x.first!==null).length;
    const months=grid.map(x=>x.month);
    return `At ${unit(state.growth)}% weekly growth, ${count} of ${grid.length} scenarios reach weekly break-even within 52 weeks. Four-week contribution ranges from ${whole(Math.min(...months))} to ${whole(Math.max(...months))}.`;
  }
  function renderMatrix(){
    const grid=S.compare(state,proxy,rates()),key=$("grid-metric").value;
    const runLabel=p=>p.cadence===1?"Weekly":"Every 4 weeks";
    const rateLabel=p=>p.cut+(p.mode==="points"?" pp":"%");
    const weeksLabel=t=>t===null?"Over 52 or never":"Week "+t;
    const cell=x=>key==="first"||key==="recovery"?weeksLabel(x[key]):
      key==="monthOrders"?int(x.monthOrders):whole(key==="week4"?x.week4.cm:x.month);
    $("grid-growth").innerHTML=[...new Set([-2,0,2,5,10,state.growth])].sort((a,b)=>a-b).map(g=>opt(g,g+"%")).join("");
    $("grid-growth").value=state.growth;
    const rows=[];
    grid.forEach(({patch:p},i)=>{
      if(i%4===0)rows.push([runLabel(p),rateLabel(p)]);
      const active=state.cadence===p.cadence&&state.cut===p.cut&&(state.mode==="lost"?"relative":state.mode)===p.mode&&
        (state.mode==="lost"?0:state.retention)===p.retention;
      rows.at(-1).push(`<button class="matrix-cell" aria-pressed="${active}" data-case="${i}">${cell(grid[i])}</button>`);
    });
    $("grid-table").innerHTML=tab(["Timing","Cut","0% stay","50% stay",unit(proxy)+"% stay","100% stay"],rows);
    $("grid-note").textContent=gridSummary(grid)+" % cuts compound on the remaining share. pp means percentage points. At 0% retention every affected order disappears. Counts of scenarios are not probabilities.";
    $("grid-table").querySelectorAll("button").forEach(b=>b.onclick=()=>{
      more=[];update(grid[+b.dataset.case].patch);$("f-tiles").scrollIntoView({block:"start"});
    });
    $("grid-export").onclick=()=>{
      const header=["City","Weekly growth %","Timing","Cut","Order retention %","4-week orders","4-week INR","Week 4 INR","Break-even week","Recovery week","Fee","AOV","Discount","Goods margin %","Rider","Pack","Night store cost","Stores","Weekly AOV growth %","Staged coverage"];
      const csv=grid.map(x=>[titleCity(),state.growth,runLabel(x.patch),rateLabel(x.patch),x.patch.retention,x.monthOrders.toFixed(2),x.month.toFixed(2),x.week4.cm.toFixed(2),x.first??"Not in 52",x.recovery??"Not in 52",state.fee,state.aov,state.discount,state.margin,state.rider,state.pack,state.rent,state.staged?14:state.stores,state.aovGrowth,state.staged]);
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([[header,...csv].map(r=>r.join(",")).join("\n")],{type:"text/csv"}));
      a.download="night-scenarios-"+state.city+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
  }

  function update(patch){
    if(Object.keys(patch).some(k=>k!=="horizon"))chosen=null;
    if(patch.retention===null)patch.retention=proxy;
    if(patch.city&&patch.city!==state.city){
      const {cut,retention,growth,cadence,mode,horizon}=state;
      state={...defaults(patch.city),cut,retention,growth,cadence,mode,horizon};
    }
    if(patch.retention!==undefined&&state.mode==="lost"&&patch.mode===undefined)state.mode="relative";
    Object.assign(state,patch);renderPlan();
  }
  function resetPlan(){
    state=defaults("All");more=[];chartMode="cm";focus=4;lastChat=false;chosen="waiver";
    $("f-messages").replaceChildren();renderPlan();
  }
  function runPreset(key){
    view(false);
    chosen=key;
    state={...defaults("All"),...presets[key][2]};
    focus=state.horizon;chartMode="cm";more=[];lastChat=true;
    renderPlan();
    return summary();
  }
  function summary(){
    const x=S.project(state),end=x.weeks[state.horizon-1];
    return (chosen?presets[chosen][0]:"Custom scenario")+" · "+titleCity()+"\n"+
      cutLabel()+" cut "+cadence()+", ₹"+int(state.rent)+" shifts, "+(state.staged?"14 then 12":state.stores)+" stores, ₹"+state.rider+" rider and ₹"+state.pack+" packaging. Weekly growth of "+unit(state.growth,3)+"% in orders and "+unit(state.aovGrowth,3)+"% in basket value.\n"+
      state.horizon+" weeks: "+whole(end.total)+" contribution. Week "+state.horizon+" ends "+S.label(state.horizon,true)+" with "+int(end.orders)+" orders at "+money(end.aov)+" AOV.\nWeekly break-even: "+(x.first?milestone(x.first):"not reached within 52 weeks")+". Full recovery: "+(x.recovery?milestone(x.recovery):"not reached within 52 weeks")+".";
  }
  function runRequest(raw){
    const q=S.normalize(raw);
    if(/(?:show|compare|run|list) (?:all )?(?:the )?(?:presets|plans|experiments|scenarios|simulations)\b/.test(q)){
      view(false);
      const plans=Object.entries(presets).map(([key,[label,,patch]])=>({key,label,x:S.project({...defaults("All"),...patch})}));
      const table=$("f-all-plans");
      table.innerHTML='<h2>All six plans · all cities</h2><p class="note">Each row starts from the original costs and volumes. Select a plan to load its assumptions below.</p><div class="scroll">'+tab(
        ["Scenario","13 weeks","26 weeks","52 weeks","First week ≥0","Full recovery"],
        plans.map(({key,label,x})=>['<button class="link" data-load="'+key+'">'+label+'</button>',...[13,26,52].map(w=>whole(x.weeks[w-1].total)),...[x.first,x.recovery].map(w=>w?"W"+w:"None in 52w")]))+'</div>';
      table.querySelectorAll("[data-load]").forEach(btn=>btn.onclick=()=>runPreset(btn.dataset.load));
      table.hidden=false;lastChat=false;
      return "All cities · projected contribution over 26 weeks. Choose a plan below to load the chart.\n"+
        plans.map(({label,x})=>label+" · "+whole(x.weeks[25].total)).join("\n");
    }
    const archive=!/%|₹|what if/.test(q)&&[
      [/(?:daily|5.day|five.day|weekly).*(?:orders|aov|basket|trend|deliver)|order trends|historical|orders by week|day by day|week by week/,0],
      [/before.*after|launch comparison/,1],[/same buyers|returning customers/,2],
      [/a\/b|randomi[sz]|fee (?:waiver )?(?:trial|experiment)|conversion/,3],[/novelty|wear off/,4],
      [/basket sensitivity|aov sensitivity/,5],[/proposed tests|cost tests|proposed experiments/,6]
    ].find(([re])=>re.test(q));
    if(archive){
      const idx=archive[1],band=/all hours/.test(q)?"all":/daytime|day orders/.test(q)?"day":"night";
      view(true);lastChat=false;
      const result=explore(idx,band,/daily|day by day/.test(q)?1:/weekly|by week/.test(q)?7:5);
      return idx===0?"Showing observed "+band+" orders and AOV. Use the period selector or drag the date slider below.":"Study data · "+result;
    }
    if(/^(?:run|try|simulate|start|show|model)?\s*(?:the )?(?:baseline|no changes?|unchanged|what if nothing changes|do nothing|status quo)[?.! ]*$/.test(q))return runPreset("baseline");
    if(!/%|₹|\d+ stores|bengaluru|hyderabad|gurugram|mumbai/.test(q)){
      const match=[
        [/combined plan|combined scenario|combined test|combined experiment/,"combined"],
        [/lower shift|shift cost (?:test|experiment)|cheaper shift|night staffing/,"shifts"],
        [/fewer stores|staged|reduced coverage|14 (?:then|to) 12/,"staged"],
        [/aov growth|basket growth|same aov|aov keeps|basket value keeps|observed (?:basket|aov)|basket trend/,"basket"],
        [/^(?:run|try|simulate) (?:the )?(?:fee waiver|free delivery)(?: test| scenario)?[?.! ]*$/,"waiver"]
      ].find(([re])=>re.test(q));
      if(match)return runPreset(match[1]);
    }
    if(/(?:compare|run|show|try).*6%?\s*(?:to|through|-)\s*15%/.test(q)){
      view(false);
      more=Array.from({length:10},(_,i)=>6+i);
      update({cut:6,mode:"relative",cadence:1});lastChat=true;
      return "Weekly waiver cuts · 26-week contribution at current costs and demand assumptions\n"+more.map(cut=>cut+"% · "+whole(S.project({...state,cut}).weeks[25].total)).join("\n")+"\nThe chart shows 6%. Pick any rate below.";
    }
    if(/(?:observed|same|continue).*?(?:decline|order trend)|orders keep falling/.test(q)){
      view(false);update({growth:trends.basket.cases[1].weekly_order_rate*100});lastChat=true;return summary();
    }
    return null;
  }
  function reply(raw){
    const request=runRequest(raw);
    if(request!==null)return request;
    const parsed=S.parse(raw,Object.keys(data.stores));
    if(parsed.error)return parsed.error;
    view(false);
    if(parsed.reset){resetPlan();return "Restored all cities, the 8% weekly cut and the original costs."}
    const {patch}=parsed;
    const cuts=parsed.cuts.length?parsed.cuts:more;
    more=cuts;focus=4;update(patch);lastChat=true;
    if(parsed.all){
      const grid=S.compare(state,proxy,rates());
      return titleCity()+" · "+gridSummary(grid)+" See Compare all scenarios in Forecast for weekly and four-week cuts, relative and percentage-point cuts, and 0%, 50%, 87.1% or 100% of affected orders staying paid.";
    }
    if(cuts.length<=1)return summary();
    const base=S.project({...state,cut:0}), active=S.project(state);
    const result=(cuts.length?cuts:[state.cut]).map(cut=>{
      const x=S.project({...state,cut}),delta=x.month-base.month;
      return `${cutLabel(cut)} cut · ${whole(x.month)} in four weeks (${delta>0?"+":""}${whole(delta)} vs no cut). Week 4 alone: ${whole(x.week4.cm)}, ${pct(x.week4.freeRate)} free. Weekly break-even: ${x.first?milestone(x.first):"not reached within 52 weeks"}. Recovery: ${x.recovery?milestone(x.recovery):"not reached within 52 weeks"}. ${hurdle(x)}`;
    });
    return [`${titleCity()} · ${cadence()} · ${unit(active.retention*100)}% retained · ${unit(state.growth)}% weekly growth · ₹${state.fee} paid fee. First four weeks end 20 Dec 2026.`,...result,
      ...(cuts.length>1?["The chart shows the first cut. Select another in the comparison table."]:[])].join("\n");
  }
  function send(text){
    const response=reply(text);
    for(const [cls,str] of [["question",text],["",response]]){
      const line=document.createElement("div");line.className="bubble "+cls;line.textContent=str;$("f-messages").append(line);
    }
    $("f-messages").scrollTop=$("f-messages").scrollHeight;$("f-question").value="";
  }
  $("f-tiles").insertAdjacentHTML("afterend",'<p id="f-policy"></p>');
  $("f-comparison").insertAdjacentHTML("afterend",'<div id="f-ceiling" class="summary"></div>');
  for(const id of ["city","mode","cadence","horizon"]){
    $("f-"+id).onchange=e=>update({[id]:["city","mode"].includes(id)?e.target.value:+e.target.value});
  }
  $("grid-metric").onchange=renderMatrix;
  $("grid-jump").onclick=()=>{view(false);$("f-grid").scrollIntoView({block:"start"})};
  $("grid-growth").onchange=e=>update({growth:+e.target.value});
  for(const [id] of controls)$("f-"+id).oninput=e=>{if(id==="cut")more=[];update({[id]:+e.target.value})};
  document.querySelectorAll("[data-cut]").forEach(b=>b.onclick=()=>{more=[];update({cut:+b.dataset.cut})});
  document.querySelectorAll("[data-growth]").forEach(b=>b.onclick=()=>update({growth:+b.dataset.growth}));
  document.querySelectorAll("[data-chart]").forEach(b=>b.onclick=()=>{chartMode=b.dataset.chart;renderPlan()});
  $("f-reset").onclick=resetPlan;
  $("f-coverage").onchange=ev=>update({stores:16,staged:ev.target.value==="staged"});
  document.querySelectorAll("[data-preset]").forEach(btn=>btn.onclick=()=>runPreset(btn.dataset.preset));
  $("f-clear").onclick=()=>{$("f-messages").replaceChildren();lastChat=false;more=[];renderPlan()};
  $("f-ask").onsubmit=e=>{e.preventDefault();const q=$("f-question").value.trim();if(q)send(q)};
  for(const q of ["Run all plans","Compare 8% and 10% weekly cuts","Try ₹2,000 shifts and 1% growth","Run the AOV growth test","Show daily orders"]){
    const b=document.createElement("button");b.textContent=q;b.onclick=()=>send(q);$("f-prompts").append(b);
  }
  let priorWidth;
  new ResizeObserver(([entry])=>{
    if(entry.contentRect.width&&priorWidth!==entry.contentRect.width){
      priorWidth=entry.contentRect.width;chart(S.project(state),S.project({...state,cut:0}));
    }
  }).observe($("f-graph"));
  renderPlan();
  return {reply,renderPlan,follow:q=>lastChat&&/^(?:and |what about |how about |instead |when |for |in |[0-9])/.test(q),clear:()=>{lastChat=false}};
}

