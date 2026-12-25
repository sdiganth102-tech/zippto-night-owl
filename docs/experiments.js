/* The dashboard uses aggregate order and customer data only. */
const habitStudy = (() => {
  const {calendar:c, event:e} = habitData;
  const rate=(x,n=e.customers)=>pct(100*x/n);
  const freq=x=>x.toFixed(3);
  const start=r=>new Date(r.start+"T00:00:00Z").toLocaleDateString("en-GB",
    {day:"numeric",month:"short",timeZone:"UTC"});
  const question="Did customers keep ordering after their first night order?";

  const {free_delivery:free,control:paid}=habitData.arms;
  const arms=[free,paid], names=["Free","Paid ₹25"];

  // Include all assigned customers, even in weeks without a delivery.
  function comparison(metrics){
    return ["free_delivery","control"].map((arm,i)=>{
      const customers=i?metrics.checks.control_n:metrics.checks.free_n;
      function period(time){
        const [orders,gmv,,,,,,contribution]=metrics.cube["All|"+time+"|all|"+arm];
        // Weeks do not overlap, so their distinct customer-day counts are additive.
        const first=time==="pre"?0:8;
        const days=habitData.arms[arm].assigned.rows.slice(first,first+8)
          .reduce((sum,r)=>sum+r.ordering_days_per_customer,0);
        return {days,spend:gmv/customers/8,orders:orders/customers,frequency:orders/customers/8,
          basket:gmv/orders,contribution:contribution/customers};
      }
      return {customers,before:period("pre"),after:period("post")};
    });
  }

  const icon=(path)=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const feeIcon=icon('<path d="M4 5h15M4 10h15M5 5h4a5 5 0 0 1 0 10H5l9 6"/>');
  const repeatIcon=icon('<path d="M4 11V9a4 4 0 0 1 4-4h12m-4-4 4 4-4 4M20 13v2a4 4 0 0 1-4 4H4m4 4-4-4 4-4"/>');
  const customerGroups=["Free","₹25 fee"];
  const change=(g,key)=>(g.after[key]/g.before[key]-1)*100;
  const signed=v=>(v>0?"+":"")+v.toFixed(1)+"%";
  const moneyShort=v=>"₹"+int(v);

  // Use measured observations only. Each point also responds to keyboard focus or a tap.
  function trend({title,caption,series,labels,ticks,format,finding}){
    const x=i=>42+i*434/(labels.length-1);
    const y=v=>164-145*(v-ticks[0])/(ticks.at(-1)-ticks[0]);
    const describe=i=>labels[i]+" · Free "+format(series[0][i])+" · ₹25 fee "+format(series[1][i]);
    const paths=series.map((line,j)=>`<g class="curve series-${j}">
      <polyline points="${line.map((v,i)=>x(i)+","+y(v)).join(" ")}"/>
      ${line.map((v,i)=>j?`<rect x="${x(i)-4}" y="${y(v)-4}" width="8" height="8"/>`:
        `<circle cx="${x(i)}" cy="${y(v)}" r="4.5"/>`).join("")}</g>`).join("");
    return `<figure class="study-chart">
      <div class="chart-heading"><h3>${title}</h3><small>Select a week</small></div><p class="chart-note">${caption}</p>
      <div class="plot-area">
        <svg viewBox="0 0 514 198" role="img" aria-label="${title}">
          ${ticks.map(t=>`<path d="M35 ${y(t)}H490"/><text x="30" y="${y(t)+4}" text-anchor="end">${t}${labels.length===4?"%":""}</text>`).join("")}
          ${labels.map((label,i)=>`<text x="${x(i)}" y="187" text-anchor="middle">${label}</text>`).join("")}
          ${paths}
        </svg>
        ${labels.map((label,i)=>`<button type="button" class="inspect-point" style="left:${100*x(i)/514}%;width:${labels.length===4?15:11}%" aria-label="${describe(i)}" data-week="${i}"></button>`).join("")}
      </div>
      <div class="week-readout" aria-live="polite"></div>
      <figcaption>${finding}</figcaption>
    </figure>`;
  }

  function evidenceTable(title,subtitle,rows){
    return `<div class="study-table"><h3>${title}</h3><p class="chart-note">${subtitle}</p>
      <table><thead><tr><th scope="col">Measure</th>${customerGroups.map((name,i)=>`<th scope="col"><span class="series-${i} marker">${name}</span></th>`).join("")}</tr></thead>
      <tbody>${rows.map(([name,values])=>`<tr><th scope="row">${name}</th>${values.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>
    </div>`;
  }

  function feeStudy(groups){
    const [a,b]=groups;
    const gap=b.after.contribution-a.after.contribution;
    const series=arms.map(g=>g.assigned.rows.slice(8).map(r=>1000*r.night/r.customers));
    const extra=Math.round((a.after.orders-b.after.orders)*100);
    const lift=data.effects.lift_pct;
    return {
      type:"Randomized fee test", question:"Did free night delivery pay for itself?",
      setup:`Zippto randomly offered ${int(a.customers)} customers free night delivery. The other ${int(b.customers)} faced a ₹25 fee. We checked whether extra orders covered the lost fees.`,
      verdict:"Keep the ₹25 fee.",
      conclusion:`Across day and night, the free group placed about ${extra} more orders per 100 customers. The paid group still contributed <b>${money(gap)} more per customer</b> over eight weeks, before shared store costs.`,
      result:`Free delivery lifted night orders per customer by ${pct(lift.diff)}. The gap nearly disappeared by week eight.`,
      chart:{
        title:"Night orders per 1,000 customers",caption:"Each week after launch · all assigned customers",
        labels:c.rows.slice(8).map(r=>start(r).replace("Sept","Sep")),series,ticks:[70,80,90,100,110],
        format:v=>v.toFixed(2),
        finding:`The free group placed <b>${Math.round(series[0][0]-series[1][0])} extra night orders</b> per 1,000 people in week one. By week eight, both groups placed about ${Math.round(series[0][7])}.`
      },
      table:evidenceTable("What changed across the app?","Day + night · before → after launch",[
        ["Weekly orders per 100 users",groups.map(g=>pair(g,"frequency",v=>(v*100).toFixed(1)))],
        ["Order growth",groups.map(g=>signed(change(g,"orders")))],
        ["Average basket",groups.map(g=>pair(g,"basket",moneyShort))],
        ["Weekly spend per user",groups.map(g=>pair(g,"spend",moneyShort))],
        ["8-week contribution per user",groups.map(g=>pair(g,"contribution",money))]
      ]),
      note:"Zippto keeps 22% of the discounted basket before delivery costs. Its share of the extra spending didn’t cover the lost fees.",
      method:`We compared everyone as assigned, including customers with zero orders. The night order lift compares the two groups after launch. Its 95% confidence interval is ${pct(lift.low)} to ${pct(lift.high)}. The before-and-after changes also reflect the introduction of night delivery.\nContribution equals 22% of basket value after discounts, plus collected fees, less rider and packaging costs. Shared store costs and overhead are excluded. A higher contribution does not establish overall profitability.`
    };
  }

  function pair(group,key,format){
    return format(group.before[key])+" → "+format(group.after[key]);
  }

  function habitReport(groups){
    const m=habitData.effects.multiple_weeks;
    const series=arms.map(g=>g.event.rows.slice(4).map(r=>100*r.night_buyers/r.customers));
    const share=k=>100*e.after[k]/e.customers;
    return {
      type:"Follow-up to the fee test",question:"Did ordering become a habit?",
      setup:"We followed the same 42,000 customers to see who ordered on more days and who came back at night. We counted each purchase date once. App visits weren’t recorded.",
      verdict:"Customers came back. A lasting habit is uncertain.",
      conclusion:`Among the ${int(e.customers)} buyers with four weeks of follow-up, <b>${pct(share("any_night"))}</b> ordered at night again within 28 days. Only <b>${pct(share("every_night_week"))}</b> did so in all four weeks.`,
      result:`Free delivery raised the share ordering at night in two or more weeks by ${m.difference.toFixed(2)} percentage points. Both groups ordered more often and spent less per basket.`,
      chart:{
        title:"Who came back at night?",caption:`Share of ${int(e.customers)} early night buyers · weeks after first night order`,
        series,labels:["Week 1","Week 2","Week 3","Week 4"],ticks:[28,30,32,34,36,38],format:pct,
        finding:`Within 28 days, <b>${pct(100*free.event.after.any_night/free.event.customers)} of free</b> and <b>${pct(100*paid.event.after.any_night/paid.event.customers)} of paid</b> night buyers ordered at night again.`
      },
      table:evidenceTable("How often did customers order?","All 42,000 customers · before → after launch",[
        ["Purchase days per user",groups.map(g=>pair(g,"days",v=>v.toFixed(2)))],
        ["Orders per user",groups.map(g=>pair(g,"orders",v=>v.toFixed(2)))],
        ["Average basket",groups.map(g=>pair(g,"basket",moneyShort))],
        ["Ordered at night in 2+ weeks¹",[pct(m.free),pct(m.control)]]
      ]),
      note:`¹ After launch, ${int(free.assigned.after.two_night_weeks)} free and ${int(paid.assigned.after.two_night_weeks)} paid customers ordered at night in at least two separate weeks.`,
      method:`This is a second look at the same randomized test. The repeat-rate difference uses all assigned users, including nonbuyers. Its 95% confidence interval is ${m.ci95_low.toFixed(2)} to ${m.ci95_high.toFixed(2)} percentage points.\nThe chart follows ${int(free.event.customers)} free and ${int(paid.event.customers)} paid buyers whose first night order was by 25 October. We excluded that date and observed the next 28 days. A buyer may appear in multiple weeks. These buyers chose to try nights, so the chart alone cannot establish a fee effect. We did not observe behaviour after the offer ended.`
    };
  }

  function showReport(study){
    $("study-view").innerHTML=`<div class="study-intro">
      <div class="study-setup">
        <span class="kicker">${study.type}</span>
        <h1>${study.question}</h1>
        <p>${study.setup}</p>
      </div>
      <div class="study-conclusion">
        <span class="kicker">Conclusion</span><h2>${study.verdict}</h2>
        <p>${study.conclusion}</p>
      </div>
    </div>
    <article class="study-results">
      <div class="result-title"><h2>What happened</h2><p>${study.result}</p></div>
      <div class="study-columns">${trend(study.chart)}<div>${study.table}<p class="table-note">${study.note}</p></div></div>
    </article>
    <details class="study-method"><summary>How we measured this</summary>
      <p>Before launch covers 3 August–27 September 2026. After launch covers 28 September–22 November 2026. Night orders were placed from midnight to 4 AM IST. Average basket is total GMV divided by delivered orders.</p>
      ${study.method.split("\n").map(p=>`<p>${p}</p>`).join("")}
    </details>`;
    const buttons=$("study-view").querySelectorAll(".inspect-point");
    const {labels,series,format}=study.chart;
    function inspect(index){
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
      $("study-view").querySelector(".week-readout").innerHTML=`<b>${labels[index]}</b>${series.map((line,i)=>
        `<span class="series-${i} marker">${customerGroups[i]} <b>${format(line[index])}</b></span>`).join("")}`;
    }
    buttons.forEach((b,i)=>{
      b.onmouseenter=b.onfocus=b.onclick=()=>inspect(i);
    });
    inspect(0);
  }

  function render(){
    const studies=[["Delivery fees",feeIcon,feeStudy],["Repeat orders",repeatIcon,habitReport]];
    const root=$("test");
    root.innerHTML=`<div class="experiment-brief">
      <div class="study-head"><div class="study-menu" role="group" aria-label="Choose experiment">
        ${studies.map(([name,icon],i)=>`<button type="button" aria-controls="study-view">${icon}<span><small>Experiment ${i+1}</small>${name}</span></button>`).join("")}
      </div>
      <div class="study-dates"><span>8 weeks before</span> 3 Aug – 27 Sep <i></i> <span>8 weeks after</span> 28 Sep – 22 Nov 2026</div></div>
      <div id="study-view"></div>
    </div>`;
    const buttons=root.querySelectorAll(".study-menu button");
    const groups=comparison(data);
    function select(index){
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
      showReport(studies[index][2](groups));
    }
    buttons.forEach((b,i)=>b.onclick=()=>select(i));
    const requested=document.body.dataset.study||new URLSearchParams(location.search).get("study");
    select(requested==="2"?1:0);
  }

  function explore(window="calendar",arm="both"){
    const event=window==="event", group=(arm==="both"?habitData:habitData.arms[arm])[window];
    $("f-history").innerHTML=`<article><div class="title"><h2>Weekly order frequency</h2>
      <select aria-label="Night delivery group" id="habit-arm">
      <option value="both">Both groups</option><option value="free_delivery">Free delivery</option><option value="control">Paid ₹25</option></select>
      <select aria-label="Comparison window" id="habit-window">
      <option value="calendar">8 weeks around launch</option><option value="event">4 weeks around first night</option></select></div>
      <p class="note">${int(group.customers)} customers, including inactive weeks. ${event?"Weeks −1 and +1 cover the seven days immediately before and after the first night order date. That date is excluded.":"Each row covers seven days from the listed Monday in 2026. Night service started on 28 September."}</p>
      <div class="scroll">${tab([event?"Relative week":"Week of","Active buyers","Day orders","Night orders","Total orders","Orders per buyer","Ordering days per buyer"],
        group.rows.map(r=>[event?(r.week>0?"+":"")+r.week:start(r),int(r.active),int(r.day),int(r.night),int(r.orders),freq(r.per_customer),freq(r.ordering_days_per_customer)]))}</div></article>`;
    $("habit-window").value=window;
    $("habit-arm").value=arm;
    $("habit-arm").onchange=ev=>explore(window,ev.target.value);
    $("habit-window").onchange=ev=>explore(ev.target.value,arm);
  }

  function answer(q){
    if(/experiment\s*0?2\b/.test(q)){
      const results=comparison(data).map((g,i)=>{
        const pair=key=>g.before[key].toFixed(2)+" → "+g.after[key].toFixed(2);
        return names[i]+" · "+pair("days")+" purchase days and "+pair("orders")+" orders per person. Average basket "+money(g.before.basket)+" → "+money(g.after.basket)+".";
      });
      return {kind:"Observed",window:"calendar",label:"Weekly data by fee",path:"results/habit_by_fee.csv",
        body:results.join("\n")+"\nEach period spans eight weeks. We can measure purchases, but the data cannot show app visits or a lasting habit.",
        tips:["Was free night delivery worth it?"]};
    }
    if(/experiment ?0?1\b|was free (?:night )?delivery worth/.test(q)&&!/first night|weekly returns/.test(q)){
      const [a,b]=comparison(data);
      return {kind:"Observed",window:"calendar",label:"Order and cost totals",path:"docs/metrics.json",
        body:`Weekly orders per assigned customer rose from ${freq(a.before.frequency)} to ${freq(a.after.frequency)} in the free group and from ${freq(b.before.frequency)} to ${freq(b.after.frequency)} in the paid group. Average baskets fell in both groups. The paid group contributed ${money(b.after.contribution-a.after.contribution)} more per customer over eight weeks before shared store costs.`,
        tips:["Compare free vs paid after first night order"]};
    }
    if(/free|paid|control|waiver/.test(q)&&/first night|hooked|weekly returns|experiment ?0?1\b|before and after launch|night habit/.test(q)){
      const event=/first night|hooked|returns|habit/.test(q);
      const body=event
        ?arms.map((a,i)=>names[i]+" · "+int(a.event.after.any_night)+" of "+int(a.event.customers)+" returned at night within 28 days ("+rate(a.event.after.any_night,a.event.customers)+").").join("\n")
        :arms.map((a,i)=>names[i]+" · "+freq(a.calendar.before.frequency)+" → "+freq(a.calendar.after.frequency)+" orders per night buyer per week.").join("\n");
      return {body:body+"\nThese figures describe night buyers only. Experiment 1 summarizes all assigned customers.",
        window:event?"event":"calendar",kind:"Observed",path:"results/habit_by_fee.csv",label:"Weekly data by fee",tips:[question]};
    }
    if(!/hooked|habit|first night|after (?:their )?first (?:night )?order|experiment ?0?1\b|weekly (?:frequency|returns)|how (?:often|frequent)|before and after launch/.test(q))return null;
    const event=/first night|first order|hooked|habit|return/.test(q);
    const body=event
      ?`Of ${int(e.customers)} buyers with 28 days of follow-up, ${rate(e.after.any_night)} ordered again at night and ${rate(e.after.every_night_week)} did so in all four weeks. Excluding the first night order date, weekly orders per buyer rose from ${freq(e.before.frequency)} to ${freq(e.after.frequency)}. This cannot prove a lasting habit.`
      :`The same ${int(c.customers)} night buyers averaged ${freq(c.before.frequency)} orders per week before launch and ${freq(c.after.frequency)} afterward. Day orders moved from ${freq(c.before.daytime)} to ${freq(c.after.daytime)}. Weeks without deliveries count as zero.`;
    return {body,window:event?"event":"calendar",kind:"Observed",path:"results/habit_weekly.csv",label:"Weekly customer data",
      tips:[event?"Compare weekly frequency before and after launch":question]};
  }
  return {render,explore,answer};
})();
