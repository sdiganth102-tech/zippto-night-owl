/* The experiment log keeps observed comparisons, the randomized trial and scenarios distinct. */
function buildExperiments(data,t,refs){
  const root=$("f-history"), e=data.effects, b=t.basket, cs=data.checks;
  const fmt=(x,d=2)=>x.toFixed(d), delta=(v,d=2)=>(v>0?"+":"")+fmt(v,d)+"%";
  const change=(v,w)=>delta(100*(v/w-1)), lac=v=>money(v/100000)+" lakh";
  const day=s=>new Date(s+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
  const span=r=>day(r.start)+(r.end===r.start?"":" – "+day(r.end));
  const grid=(heads,rows)=>`<div class="scroll">${tab(heads,rows)}</div>`;
  const choices=(name,options,value)=>`<div class="ex-switch" role="group" aria-label="${name}">${options.map(([v,label])=>`<button data-ex="${v}" aria-pressed="${v===value}">${label}</button>`).join("")}</div>`;
  const verdict=msg=>`<div class="ex-verdict">${msg}</div>`;
  const mini=(label,v,caption)=>`<div><small>${label}</small><strong>${v}</strong><span>${caption}</span></div>`;
  const cards=(...items)=>`<div class="ex-cards">${items.join("")}</div>`;
  const ci=(name,r,d)=>[name,...[r.control,r.free,r.diff].map(x=>fmt(x,d)),fmt(r.low,d)+" to "+fmt(r.high,d),r.p<.001?"&lt;0.001":fmt(r.p,3)];
  const stats=["Measure","Control","Free","Difference","95% interval","p"];
  const steps=[
    ["Order trends","Observed","Did night orders and baskets grow together?","Orders fell 5.20% between four-week halves. AOV rose 0.34%."],
    ["Launch","Before and after","Did the launch change total orders or spend?","Deliveries rose 21.27%. Overall AOV fell 3.19%."],
    ["Same buyers","Matched customers","Did returning customers spend more?","Among 5,865 night buyers, average spend fell ₹0.23."],
    ["Fee waiver","Randomized trial","Did free delivery improve the economics?","14.85% more orders per assigned user, ₹12.48 less contribution before stores."],
    ["Novelty","Trial follow-up","Did the free delivery advantage last?","The weekly advantage shrank 66% in the second half."],
    ["Break-even","Simulation","Can rising basket value pay for night shifts?","No weekly break-even in 52 weeks at the four-week pace."],
    ["Cost tests","Simulations and proposals","Which operating changes are worth testing?","Pricing alone still loses money at flat demand. Verify savings before expanding."]
  ];
  const num=i=>String(i+1).padStart(2,"0");
  root.innerHTML=`<div class="ex-top"><div><span class="kicker">ALL FOUR CITIES &nbsp; / &nbsp; 3 AUG – 22 NOV 2026 &nbsp; / &nbsp; IST</span><h2>Explore the study data</h2></div>
    <button class="subtle" id="ex-index">View all findings ↓</button></div>
    <div class="ex-nav" aria-label="Study selector">${steps.map(([name],i)=>`<button data-study="${i}"><small>${num(i)}</small> ${name}</button>`).join("")}</div>
    <article id="ex-panel"></article>
    <article id="ex-register"><div class="ex-top"><h2>Findings by study</h2><span class="note">Only the delivery fee was randomized</span></div>
    ${steps.map(([name,type,q,result],i)=>`<button class="ex-row" data-study="${i}"><span><b>${num(i)} &nbsp; ${name}</b><small>${type}</small></span><span>${q}</span><span>${result}</span><b aria-hidden="true">↗</b></button>`).join("")}</article>`;
  const panel=$("ex-panel");
  let step=5,band="night",basis=28,decline=false,active=0;
  function show(i,scroll=false){
    active=i;
    root.querySelectorAll("[data-study]").forEach(btn=>btn.setAttribute("aria-pressed",+btn.dataset.study===i));
    const [,type,q]=steps[i];
    panel.innerHTML=`<div class="ex-top"><div><div class="kicker">${num(i)} &nbsp; / &nbsp; ${type.toUpperCase()}</div><h2>${q}</h2></div>
      <div class="ex-arrows"><button class="subtle" id="ex-back" aria-label="Previous study" ${i===0?"disabled":""}>←</button>
      <span>${i+1} / ${steps.length}</span><button class="subtle" id="ex-forward" aria-label="Next study" ${i===steps.length-1?"disabled":""}>→</button></div></div><div id="ex-body"></div>`;
    $("ex-back").onclick=()=>show(i-1,true);
    $("ex-forward").onclick=()=>show(i+1,true);
    [trendsView,launchView,buyersView,trialView,noveltyView,breakEven,policy][i]($("ex-body"));
    if(scroll)root.querySelector(".ex-nav").scrollIntoView({block:"nearest",inline:"nearest"});
  }
  root.querySelectorAll("[data-study]").forEach(btn=>btn.onclick=()=>show(+btn.dataset.study,true));
  $("ex-index").onclick=()=>$("ex-register").scrollIntoView({block:"start"});
  function trendsView(out){
    out.innerHTML=`<div class="ex-controls">
      <label>Service window <select id="ex-band"><option value="night">Night · since launch</option><option value="day">Day · before vs after</option><option value="all">All hours · before vs after</option></select></label>
      ${choices("Group orders by",[[1,"Daily"],[5,"5 days"],[7,"Weekly"],[28,"4 weeks"]],step)}</div>
      <div id="ex-output"></div>`;
    $("ex-band").value=band;
    $("ex-band").onchange=ev=>{band=ev.target.value;draw()};
    out.querySelectorAll("[data-ex]").forEach(btn=>btn.onclick=()=>{step=+btn.dataset.ex;draw()});
    draw();
  }
  function draw(){
    panel.querySelector("h2").textContent=band==="night"?steps[0][2]:band==="day"?"How did daytime orders and AOV change?":"How did all orders and AOV change?";
    panel.querySelectorAll("[data-ex]").forEach(btn=>btn.setAttribute("aria-pressed",+btn.dataset.ex===step));
    const rows=t.data[band+"-"+step],pre=band==="night"?null:t.data["before-"+step];
    const vals=rows.filter(r=>r.complete), prior=pre?.filter(r=>r.complete);
    const count=vals.length,last=count-1,changes=vals.slice(1);
    const up=changes.filter(r=>r.orders_change_pct>0),both=up.filter(r=>r.aov_change_pct>0);
    const bandLabel=band==="night"?"Night":band==="day"?"Day":"All hours";
    function chart(key,title,color,format){
      const v=vals.map(r=>r[key]),old=prior?.map(r=>r[key]),all=v.concat(old||[]);
      const high=Math.max(...all),low=Math.min(...all),pad=Math.max((high-low)*.18,high*.008);
      const top=high+pad,bottom=low-pad;
      const X=i=>60+414*i/last, Y=x=>17+142*(top-x)/(top-bottom);
      const ticks=Array.from({length:4},(_,i)=>bottom+(top-bottom)*i/3).map(v=>`<text x="50" text-anchor="end" y="${Y(v)+4}">${int(v)}</text><path d="M60 ${Y(v)} H474" stroke="#d8e5e4"/>`).join("");
      const path=arr=>arr.map((v,i)=>X(i)+","+Y(v)).join(" ");
      const line=(arr,stroke,dash)=>`<polyline points="${path(arr)}" stroke="${stroke}" fill="none" stroke-width="${dash?2.2:2.8}" stroke-dasharray="${dash?"6 4":"none"}" stroke-linejoin="round"/>`;
      const labels=Array.from(new Set([0,Math.round(last/3),Math.round(2*last/3),last])).map(i=>`<text x="${X(i)}" y="184" text-anchor="middle">${prior?(step===7?"W":"D")+(i*step/(step===7?7:1)+1):day(vals[i].start)}</text>`).join("");
      const ref=old?old[last]:v[0];
      return `<div class="ex-plot" style="--series:${color}"><div class="ex-top"><b>${title}</b><span id="ex-${key}-change"></span></div>
        <strong id="ex-${key}-value">${format(v[last])}</strong><span id="ex-${key}-ref" class="note">${format(ref)}</span>
        <svg viewBox="0 0 504 198" role="img" aria-label="${title}, ${count} complete periods. Use the slider below for exact values.">
        <defs><linearGradient id="shade-${key}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".15"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
        ${ticks}<polygon fill="url(#shade-${key})" points="60,159 ${path(v)} 474,159"/>
        ${old?line(old,"#80939f",true):""}${line(v,color,false)}
        ${v.map((y,i)=>`<circle cx="${X(i)}" cy="${Y(y)}" r="${count>20?2:3.7}" fill="${color}"/>`).join("")}
        ${labels}<g id="focus-${key}"></g></svg></div>`;
    }
    const note=prior?"Solid lines show post-launch results. Dashed gray shows the matching period before launch. Both windows start on a Monday.":"Night delivery began 28 Sep. There is no earlier night average to compare.";
    $("ex-output").innerHTML=`<div class="ex-charts">${chart("orders","Delivered orders","#00796c",int)}${chart("aov","Average order value","#6650ae",money)}</div>
      <div class="ex-scrub"><label id="ex-when" for="ex-cursor"></label><input id="ex-cursor" type="range" min="0" max="${last}" value="${last}" step="1" aria-label="Inspect a period"></div>
      <p class="note">${note} ${step===5?"The last single day in each window appears only in the table.":""} Move over either chart or drag the slider.</p>
      ${verdict(`<b>${bandLabel} after launch</b> · Orders rose in ${up.length} of ${last} comparisons. Both measures rose together in ${both.length}. From the first to last full period, orders changed ${change(vals[last].orders,vals[0].orders)} and AOV changed ${change(vals[last].aov,vals[0].aov)}.`)}
      <details class="ex-data"><summary>Period table · ${rows.length} rows</summary><button id="ex-csv" class="subtle">Export CSV ↓</button><div id="ex-table"></div></details>`;
    const formats={orders:int,aov:money};
    function focus(i){
      $("ex-cursor").value=i;
      $("ex-when").textContent=span(vals[i])+(prior?" vs "+span(prior[i]):" · 2026");
      $("ex-cursor").setAttribute("aria-valuetext",$("ex-when").textContent);
      for(const key of ["orders","aov"]){
        const v=vals[i][key],ref=prior?prior[i][key]:vals[0][key],format=formats[key];
        $("ex-"+key+"-value").textContent=format(v);
        $("ex-"+key+"-ref").textContent=(prior?" vs ":" from ")+format(ref)+(prior?" before launch":" at start");
        $("ex-"+key+"-change").textContent=change(v,ref);
        const g=$("focus-"+key),svg=g.ownerSVGElement;
        const [x,y]=svg.querySelector("polyline:last-of-type").getAttribute("points").split(" ")[i].split(",");
        const old=prior?svg.querySelector("polyline").getAttribute("points").split(" ")[i].split(",")[1]:null;
        g.innerHTML=`<path d="M${x} 15 V159" stroke="#6e8990" stroke-dasharray="3 3"/>${old?`<circle cx="${x}" cy="${old}" r="5" fill="#80939f" stroke="white"/>`:""}<circle cx="${x}" cy="${y}" r="6" stroke="white" stroke-width="2" fill="var(--series)"/>`;
      }
    }
    $("ex-cursor").oninput=ev=>focus(+ev.target.value);
    panel.querySelectorAll(".ex-plot svg").forEach(svg=>{
      svg.onpointermove=svg.onpointerdown=ev=>{
        const rect=svg.getBoundingClientRect(),u=((ev.clientX-rect.left)*504/rect.width-60)/414;
        focus(Math.max(0,Math.min(last,Math.round(last*u))));
      };
    });
    focus(last);
    const heads=["After launch","Orders","AOV","Order change","AOV change","GMV",...(pre?["Before launch","Orders before","AOV before"]:[])];
    const lines=rows.map((r,i)=>[span(r)+(r.complete?"":" *"),int(r.orders),money(r.aov),...[r.orders_change_pct,r.aov_change_pct].map(v=>v==null?"—":delta(v)),money(r.gmv),...(pre?[span(pre[i]),int(pre[i].orders),money(pre[i].aov)]:[])]);
    $("ex-table").innerHTML=grid(heads,lines)+'<p class="note">Changes use the previous complete period after launch. AOV is gross basket value per delivery. * Partial period.</p>';
    $("ex-csv").onclick=()=>{
      const csv=[["window","band","start","end","days","complete","orders","gmv","aov","orders_change_pct","aov_change_pct"],
        ...[["after",rows],["before",pre||[]]].flatMap(([label,series])=>series.map(r=>[label,label==="before"?"day":band,r.start,r.end,r.days,r.complete,r.orders,r.gmv,r.aov,r.orders_change_pct,r.aov_change_pct]))];
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([csv.map(row=>row.join(",")).join("\n")],{type:"text/csv"}));
      link.download="zippto-"+band+"-"+step+"days.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
  }
  function launchView(out){
    const before=t.data["before-56"][0],post=t.data["all-56"][0],day=t.data["day-56"][0];
    out.innerHTML=`<p>Compare the eight weeks before 28 September with the eight weeks after. Night service was unavailable in the earlier period.</p>`+
      cards(mini("Total orders",change(post.orders,before.orders),"Across all hours"),mini("Daytime orders",change(day.orders,before.orders),"Same hours in both periods"),mini("Overall AOV",change(post.aov,before.aov),"After adding night orders"))+
      grid(["Window","Orders","AOV","Median basket","Gross sales"],["before","day","night","all"].map((key,i)=>{
        const r=t.data[key+"-56"][0];
        return [["Before · day only","After · day","After · night","After · all hours"][i],int(r.orders),money(r.aov),money(r.median),lac(r.gmv)];
      }))+verdict("Most of the increase in recorded deliveries came from night orders. The launch was not randomized, so this comparison cannot show how many additional orders it caused.")+
      '<button class="link" id="ex-compare">Compare daytime trends ↗</button>';
    $("ex-compare").onclick=()=>{band="day";show(0)};
  }
  function buyersView(out){
    const halves=t.data["night-28"],d=halves[1].aov-halves[0].aov;
    out.innerHTML=`<p>For each customer who ordered in both windows, compare their average basket in each period. Every customer has equal weight.</p>`+
      grid(["Group","Customers","Earlier AOV","Later AOV","Change","Spent more"],[t.same,t.day_pair].map((r,i)=>[
        i?"Day · before vs after launch":"Night · first vs last 4 weeks",int(r.count),money(r.before),money(r.after),money(r.delta),pct(100*r.up/r.count)]))+
      verdict(`Among returning night buyers, spend per order barely moved. Across all night orders, AOV rose ${money(d)} from ${money(halves[0].aov)} to ${money(halves[1].aov)}. The 95% interval for the change runs from ${money(t.interval[0])} to ${money(t.interval[1])}, so the direction is uncertain.`)+
      '<p class="note">The interval groups orders by customer and does not capture shared calendar shocks. The source has no item quantities. A higher basket value need not mean more items.</p><h3>Did night buyers order more during the day?</h3><p>Night buyers placed 3.439 daytime orders per person versus 3.437 for other customers over the launch period. The difference was inconclusive. People chose whether to order at night.</p>';
  }
  function trialView(out){
    out.innerHTML=`<p>Zippto assigned ${int(cs.control_n)} people to a ₹25 night fee and ${int(cs.free_n)} to free delivery. The trial ran from 28 Sep to 22 Nov. Per-user results include customers who never ordered.</p>`+
      cards(mini("Orders per user","+"+pct(e.lift_pct.diff),"95% interval +10.09% to +19.83%"),mini("Conversion","+0.35 pp","Inconclusive · p = 0.377"),mini("Contribution per user",money(e.variable_user.diff),"Before store costs"))+
      grid(stats,[ci("Night buyers (%)",e.conversion_pp,2),ci("Night orders / user",e.orders_user,4),ci("Orders / buyer",e.orders_buyer,3),ci("AOV (₹)",e.aov,2),ci("Before stores / user (₹)",e.variable_user,2),ci("Allocated margin / order (₹)",e.allocated_order,2),ci("Day orders / user",e.day_orders,3),ci("All hours before stores / user (₹)",e.all_hours_variable_user,2)])+
      verdict("The waiver increased order frequency. Giving up the fee cost more than the extra orders earned. The trial found no clear change in AOV or conversion.")+
      `<p class="note">Free minus control, two-sided customer-level tests. Conversion differences use percentage points. Allocation check p = ${fmt(cs.srm_p,3)}, city mix p = ${fmt(cs.city_p,3)}. Small tenure and prior activity differences remained. Adjustment produced similar estimates. Buyer-only comparisons can reflect selection.</p>`;
  }
  function noveltyView(out){
    out.innerHTML='<p>Compare the same randomized groups each week. An order advantage of 0.018 means 18 extra orders per 1,000 assigned people per week.</p>'+
      cards(mini("First 4 weeks",fmt(e.first_four.diff*1000,1),"Extra orders / 1,000 users"),mini("Last 4 weeks",fmt(e.last_four.diff*1000,1),"Extra orders / 1,000 users"),mini("Change","−66%","Weekly advantage"))+
      grid(["Week","Control / user","Free / user","Difference","95% interval","p"],Object.entries(data.weeks).map(([i,r])=>ci("W"+i,r,4)))+
      verdict("The average weekly difference fell by 0.0119 orders per user (95% interval −0.0159 to −0.0079). This is consistent with novelty wearing off. The trial cannot identify the reason.");
  }
  function breakEven(out){
    const r=b.cases.find(x=>x.days===basis&&x.decline===decline);
    const source=t.data["night-"+basis].filter(v=>v.complete);
    const w=r.first_week;
    out.innerHTML=`<p>Use the observed AOV change between the first and last complete periods. The four-week comparison uses all 56 nights. Shorter windows are sensitive to the launch week.</p>
      <div class="ex-controls">${choices("Estimate growth using",[[28,"4-week halves"],[7,"First & last week"],[5,"First & last 5 days"]],basis)}
      <select aria-label="Future orders" id="ex-demand"><option value="flat">Hold 3,538 orders a week</option><option value="trend">Continue observed order trend</option></select></div>
      <p class="note">Observed AOV ${money(source[0].aov)} → ${money(source.at(-1).aov)}. Equivalent weekly growth of ${delta(r.weekly_aov_rate*100,3)} in basket value and ${delta(r.weekly_order_rate*100,3)} in projected orders.</p>`+
      cards(mini("AOV needed",money(b.target),"At 3,538 orders a week"),mini("Week 52 AOV",money(r[52].aov),"If this pace lasts"),mini("First positive week",w?"Week "+w:"None in year 1","Weekly contribution after stores"))+
      grid(["Forecast","Weekly orders","AOV","That week","Cumulative contribution"],[13,26,52].map(i=>["Week "+i,int(r[i].orders),money(r[i].aov),money(r[i].weekly_cm),lac(r[i].total_cm)]))+
      verdict((w?`The selected pace covers a single week’s costs in week ${w}. The year still ends with a loss.`:`Basket growth does not cover costs within 52 weeks.${!decline?" Extending that pace mechanically gives week "+r.mechanical_week+" for the first nonnegative week. Eight weeks cannot support that date as a forecast.":""}`)+" The launch loss of ₹6.32 lakh is excluded from these totals.")+
      `<p class="note">From 23 Nov, start at the pooled ${money(b.base)} basket and last week’s volume. Keep fees, rupee discounts, rider costs and packaging unchanged. Each ₹1 increase in AOV adds ₹0.22 before store costs. Charge 16 × 7 × ₹2,300 weekly. These projections are illustrative.</p>`;
    $("ex-demand").value=decline?"trend":"flat";
    $("ex-demand").onchange=ev=>{decline=ev.target.value==="trend";breakEven(out);$("ex-demand").focus({preventScroll:true})};
    out.querySelectorAll("[data-ex]").forEach(el=>el.onclick=()=>{basis=+el.dataset.ex;breakEven(out);out.querySelector('[aria-pressed=true]').focus({preventScroll:true})});
  }
  function policy(out){
    const rows=[["No policy change","0|0|2300|0"],["Cut remaining waivers 8% weekly","8|0|2300|0"],["8% cut and ₹2,000 shifts","8|0|2000|0"],["Also save ₹4 / order","8|0|2000|4"],["Same changes and 1% weekly demand growth","8|1|2000|4"],["10% cut, 14 then 12 stores, flat demand","staged10|0"]];
    out.innerHTML=`<p>These scenarios hold AOV flat. They assume 87.1% of orders losing a waiver still arrive. Demand stays flat unless specified.</p>`+
      grid(["Scenario","13 weeks","26 weeks","First week ≥0"],rows.map(([name,k])=>{
        const [a,b,w]=refs.cases[k];return [name,lac(a),lac(b),w?"W"+w:"None in 52 weeks"];
      }))+verdict("The smaller network assumes 75% of each paused shift is saved and 80% of affected orders move at ₹5 extra. Verify demand and payroll savings before expansion.")+
      '<h3>Proposed field tests</h3>'+refs.studies.filter(s=>s.status==="Proposed").map(s=>`<p><b>${s.name}</b> · ${s.summary}</p>`).join("")+
      '<button class="link" id="ex-plan">Explore the forecast ↗</button>';
    $("ex-plan").onclick=()=>$("f-run-mode").click();
  }
  show(active);
  return (index,group="night",days=5)=>{
    step=days;band=group;show(index);
    return steps[index][3];
  };
}

/* A fixed reading view. All selectors, simulations and downloads live in Forecast. */
function renderFindings(data,t,refs){
  const e=data.effects,b=t.basket,night=t.data["night-7"],first=t.data["night-28"][0],last=t.data["night-28"][1];
  const teal="#00796c",purple="#6650ae",slate="#8096a2",red="#bb5036";
  const sign=x=>(x>=0?"+":"")+x.toFixed(2)+"%";
  const line=(title,items,key,fmt,color)=>{
    const a=items.map(r=>r[key]),lo=Math.min(...a),hi=Math.max(...a);
    const x=i=>29+i*67,y=n=>36+(hi-n)*100/(hi-lo||1);
    const points=a.map((v,i)=>x(i)+","+y(v)).join(" ");
    return `<div class="reading-plot"><div><b>${title}</b><strong style="color:${color}">${sign(100*(a.at(-1)/a[0]-1))}</strong></div>
      <svg viewBox="0 0 530 177" role="img" aria-label="${title} by week, ${a.map(fmt).join(", ")}">
      ${[36,86,136].map(h=>`<path d="M29 ${h}H498" stroke="#dce7e8"/>`).join("")}
      <polygon points="29,146 ${points} 498,146" fill="${color}" opacity=".07"/>
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linejoin="round"/>
      ${a.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="4.8" fill="${color}" stroke="white" stroke-width="2"/>
        <text x="${x(i)}" y="${y(v)-12}" font-weight="600">${fmt(v)}</text><text x="${x(i)}" y="165" fill="#566b77">W${i+9}</text>`).join("")}</svg></div>`;
  };
  const bars=(title,values,format=money)=>{
    const max=Math.max(...values.map(v=>Math.abs(v[1])));
    return `<div class="reading-bars"><b>${title}</b>${values.map(([name,v,c])=>`<div><span>${name}</span><i><i style="width:${100*Math.abs(v)/max}%;background:${c}"></i></i><strong>${format(v)}</strong></div>`).join("")}</div>`;
  };
  const article=(id,label,title,graph,body,wide=false)=>`<article class="reading${wide?" read-wide":""}"><span class="kicker">0${id} &nbsp; / &nbsp; ${label}</span><h2>${title}</h2>${graph}<p>${body}</p></article>`;
  const before=t.data["before-56"][0],after=t.data["all-56"][0],day=t.data["day-56"][0];
  const paired=(r,early,late)=>[[early,r.before,slate],[late,r.after,teal]];
  const trial=r=>[["Paid ₹25",r.control,slate],["Free delivery",r.free,teal]];
  const weeks=Object.values(data.weeks);
  const novelty=`<div class="reading-plot"><b>Extra night orders per 1,000 users · 95% intervals</b>
    <svg viewBox="0 0 530 194" role="img" aria-label="Weekly effect of the fee waiver in orders per thousand assigned customers, ${weeks.map(r=>(r.diff*1000).toFixed(1)).join(", ")}">
    ${[-10,0,10,20,30,40].map(v=>`<path d="M36 ${135-v*2.9}H520" stroke="${v?"#dce7e8":slate}"/><text x="16" y="${139-v*2.9}">${v}</text>`).join("")}
    ${weeks.map((r,i)=>`<g transform="translate(${60+i*62},0)"><path stroke="${teal}" stroke-width="2" d="M0 ${135-r.low*2900}V${135-r.high*2900}m-5 0h10 M-5 ${135-r.low*2900}h10"/><circle cy="${135-r.diff*2900}" r="5" fill="${teal}"/><text y="186">W${i+9}</text></g>`).join("")}
    </svg></div>`;
  const costs=[["Unchanged","0|0|2300|0"],["8% weekly cut","8|0|2300|0"],["Plus ₹2,000 shifts","8|0|2000|0"],["Plus ₹4 saved / order","8|0|2000|4"],["Plus 1% growth / wk","8|1|2000|4"]];
  const impact=costs.map(([label,key])=>[label,refs.cases[key][1]/1e5]);
  const costChart=`<div class="reading-bars signed"><b>26-week contribution · ₹ lakh</b>${impact.map(([label,v])=>`<div><span>${label}</span><i><i style="left:${80+Math.min(0,v)*3.5}%;width:${Math.abs(v)*3.5}%;background:${v<0?red:teal}"></i></i><strong>${v.toFixed(2)}</strong></div>`).join("")}</div>`;
  $("test").innerHTML=`<span class="kicker">ALL FOUR CITIES &nbsp; / &nbsp; 3 AUG – 22 NOV 2026 &nbsp; / &nbsp; IST</span>
    <h1>Experiments & findings</h1>
    <p class="note">Only the fee waiver was randomized. Forecast lets you change assumptions and explore the underlying numbers.</p>
    <div class="reading-grid">`+
    article(1,"Observed · 28 Sep – 22 Nov","Night orders fell 10.34% from launch week",
      '<div class="reading-pair">'+line("Delivered orders",night,"orders",int,teal)+line("Average order value",night,"aov",v=>"₹"+v.toFixed(1),purple)+'</div>',
      `Orders rose in two of seven weekly comparisons. Both orders and AOV rose together only in week 14. Across the two four-week halves, orders fell 5.20% and AOV rose just ${money(last.aov-first.aov)}.`,true)+
    article(2,"Before and after launch","More deliveries, lower overall basket value",
      bars("Deliveries in eight weeks",[["Before",before.orders,slate],["After · day",day.orders,teal],["After · all hours",after.orders,teal]],int)+
      bars("Average order value",[["Before",before.aov,slate],["After · day",day.aov,teal],["After · all hours",after.aov,teal]]),
      "Daytime orders rose 0.79% and total orders rose 21.27%. The data cannot separate new demand from orders that moved to another time.")+
    article(3,"Returning buyers","The same customers spent about as much",
      bars("Night AOV · buyers in both halves",paired(t.same,"First 4 weeks","Last 4 weeks"))+
      bars("Day AOV · buyers in both periods",paired(t.day_pair,"Before launch","After launch")),
      `Among ${int(t.same.count)} returning night buyers, average spend per order fell ₹0.23. Each buyer has equal weight. The daytime comparison includes ${int(t.day_pair.count)} customers.`)+
    article(4,"Randomized trial · 42,000 users","Free delivery raised frequency at a cost",
      bars("Night orders per assigned user",trial(e.orders_user),x=>x.toFixed(4))+
      bars("Contribution per user before store costs",trial(e.variable_user)),
      "Free delivery lifted orders per user by 14.85% (95% interval 10.09% to 19.83%). Contribution fell ₹12.48 per assigned user. Conversion and AOV changes were inconclusive.")+
    article(5,"Trial follow-up","The weekly advantage shrank by 66%",novelty,
      "The initial 18.0 extra orders per 1,000 assigned users per week fell to 6.1 in the second half. Novelty may have worn off, but the reason is uncertain.")+
    article(6,"AOV simulation","Basket growth falls short of break-even",
      bars("Basket value at 3,538 orders per week",[["Starting average",b.base,slate],["Week 26",b.cases[0][26].aov,purple],["Week 52",b.cases[0][52].aov,purple],["Needed to break even",b.target,teal]]),
      "Extending the observed 0.345% rise every four weeks with current costs and flat demand still leaves a ₹21.04 lakh loss after 26 weeks. The observed increase is uncertain.")+
    article(7,"Operating scenarios","Savings and demand both matter",costChart,
      "Each row adds one change. The waiver cut assumes 87.1% of affected orders remain. The last row requires verified savings and sustained growth. None of these policies has been tested in the field.")+
    '</div>';
}
