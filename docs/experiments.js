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
  function trend({title,caption,series,labels,ticks,format,finding,groups=customerGroups}){
    const x=i=>42+i*434/(labels.length-1);
    const y=v=>164-145*(v-ticks[0])/(ticks.at(-1)-ticks[0]);
    const describe=i=>[labels[i],...series.map((line,j)=>groups[j]+" "+format(line[i]))].join(" · ");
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

  function evidenceTable(title,subtitle,rows,columns=customerGroups){
    return `<div class="study-table"><h3>${title}</h3><p class="chart-note">${subtitle}</p>
      <table><thead><tr><th scope="col">${columns===customerGroups?"Measure":"First delivery"}</th>${columns.map((name,i)=>`<th scope="col"><span class="${columns===customerGroups?"series-"+i+" marker":""}">${name}</span></th>`).join("")}</tr></thead>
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
      conclusion:`Over eight weeks, the free group placed about <b>${extra} extra orders per 100 customers</b> across day and night. The money Zippto made on those extra orders didn’t cover the fees it gave up.`,
      takeaway:`Charging ₹25 left Zippto with <b>${money(gap)} more per customer</b> before shared store costs. That makes the fee the better financial choice, even though night delivery still lost money overall.`,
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
      verdict:"Most came back, but few ordered every week.",
      conclusion:`Of ${int(e.customers)} buyers we could follow for a month, <b>${pct(share("any_night"))}</b> placed another night order. Only <b>${pct(share("every_night_week"))}</b> ordered at night in each of the next four weeks.`,
      takeaway:"Free delivery encouraged some customers to order in more than one week. We’d need to follow them after the fee returns to see whether the habit lasts.",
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

  const clockIcon=icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
  const basketIcon=icon('<path d="M3 9h18l-3 11H6L3 9zm3 0 4-6m8 6-4-6M10 13v3m4-3v3"/>');

  function serviceReport(){
    // Zippto v1.1, first night through 25 Oct. Cumulative returns exclude day zero.
    const groups=habitData.service;
    const labels=["On time","Late only","Refund only","Late + refund"];
    const clean=groups[0], issues=groups.slice(1);
    const total=issues.reduce((n,g)=>n+g.n,0);
    const series=[clean.returned.map(v=>100*v/clean.n),
      clean.returned.map((_,i)=>100*issues.reduce((sum,g)=>sum+g.returned[i],0)/total)];
    return {
      type:"Customer follow-up",question:"Did a late delivery or refund put people off?",
      setup:`We tracked ${int(clean.n+total)} customers for 28 days after their first night order. A return means another delivered order at any hour.`,
      verdict:"About 94 in 100 came back either way.",
      conclusion:`Within 28 days, <b>${pct(series[1][3])}</b> ordered again after a delay or refund, compared with <b>${pct(series[0][3])}</b> after an on-time delivery without a refund. Customers in both groups averaged about three more orders.`,
      takeaway:"We saw no clear drop in repeat orders after a delivery issue. People can still come back after a frustrating experience, so these numbers alone can’t tell us whether they were satisfied.",
      result:`Customers with either issue averaged ${(issues.reduce((sum,g)=>sum+g.orders,0)/total).toFixed(2)} further orders, compared with ${(clean.orders/clean.n).toFixed(2)} for the on-time group.`,
      chart:{
        title:"Who ordered again?",caption:"Share who returned by the end of each week",
        groups:["On time","Late or refunded"],initial:3,series,labels:["Week 1","Week 2","Week 3","Week 4"],
        ticks:[50,60,70,80,90,100],format:pct,
        finding:`The lines nearly overlap. “On time” excludes refunds. The other line combines all ${int(total)} customers who had either issue.`
      },
      table:evidenceTable("After the first night order","Next 28 days · includes customers with zero returns",
        groups.map((g,i)=>[labels[i],[int(g.n),pct(100*g.returned[3]/g.n),(g.orders/g.n).toFixed(2)]]),
        ["Buyers","Returned","Orders per buyer"]),
      note:"Only 60 people had both issues. Their average is less reliable.",
      method:"We used each buyer’s first night order from 28 September to 25 October. We excluded that calendar day and followed days 1–28 in IST. A delivery was late if it exceeded the promised minutes. Any refund linked to that order counted. Each customer appears in one group.\nDelivery issues were not randomly assigned. Similar return rates cannot tell us whether customers were satisfied."
    };
  }

  function basketReport(){
    // Customer-level AOV in rupees. Both periods use the same buyers in each arm.
    const buyers=habitData.baskets;
    const total=buyers[0].n+buyers[1].n;
    const down=buyers[0].down+buyers[1].down;
    const scale=Math.ceil(Math.max(...buyers.flatMap(g=>[g.before,g.after]))/100)*100;
    const bars=buyers.map((g,i)=>`<div class="basket-pair series-${i}">
      <b class="marker">${customerGroups[i]}</b>
      ${["before","after"].map((period,j)=>`<div class="basket-line">
        <span>${j?"After":"Before"}</span><div><i style="width:${100*g[period]/scale}%"></i></div>
        <strong>${money(g[period])}</strong></div>`).join("")}</div>`).join("");
    return {
      type:"Same customers before and after",question:"Did night buyers spend more per order?",
      setup:`We compared the same ${int(total)} night buyers across eight weeks before launch and eight weeks after. Each customer counted equally.`,
      verdict:"Baskets got smaller in both groups.",
      conclusion:`After launch, the same buyers spent <b>${pct(-changeAov(buyers[0]))} less per order</b> in the free group and <b>${pct(-changeAov(buyers[1]))} less</b> in the ₹25 group. Night baskets averaged about ₹475, below both groups’ earlier averages.`,
      takeaway:"Smaller night orders helped bring down the overall average. Customers can still spend more each week by ordering more often, but Zippto shouldn’t count on bigger baskets to cover night costs.",
      result:`${int(down)} of ${int(total)} buyers (${pct(100*down/total)}) spent less per order after launch.`,
      graph:`<figure class="study-chart"><h3>Average basket per customer</h3>
        <p class="chart-note">All delivered orders · day and night</p>${bars}
        <figcaption>Each pair compares the same buyers before and after launch, including their daytime orders.</figcaption></figure>`,
      table:evidenceTable("Whose baskets changed?","Each buyer compared with their own earlier average",[
        ["Customers tracked",buyers.map(g=>int(g.n))],
        ["Spent more per order",buyers.map(g=>pct(100*g.up/g.n))],
        ["Spent less per order",buyers.map(g=>pct(100*g.down/g.n))],
        ["Night-only average",buyers.map(g=>money(g.night))]
      ]),
      note:"This comparison includes only customers who used night delivery and also ordered before launch.",
      method:"For each buyer, we divided basket value by delivered orders in each period, then averaged those individual values. The percentages compare group averages. The table counts each person’s own change.\nBuyers chose whether to try night delivery. These changes alone cannot tell us whether free delivery caused smaller orders."
    };
  }

  function changeAov(g){return 100*(g.after/g.before-1)}

  const dayIcon=icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>');
  const dayPercent=value=>(value>0?"+":"")+pct(value);

  function daytimeStudy(){
    const launch=arms.map(a=>a.calendar),first=arms.map(a=>a.event);
    // Use a single symmetric percentage scale for both measures and both windows.
    const scale=Math.ceil(Math.max(...[...launch,...first].flatMap(g=>
      ["day_orders","day_aov"].map(k=>Math.abs(change(g,k))))))||1;
    function graph(groups,key,title,format){
      return `<figure class="day-graph"><figcaption>${title}</figcaption>
        <div class="day-axis"><span>Night fee</span><span>Before → after</span><span>Change</span></div>
        ${groups.map((g,i)=>{
          const delta=change(g,key);
          const width=50*Math.abs(delta)/scale;
          return `<div class="day-row series-${i}">
            <span class="marker">${customerGroups[i]}</span>
            <span class="day-values">${format(g.before[key])} → <b>${format(g.after[key])}</b></span>
            <div class="day-delta">
              <div class="day-track" aria-hidden="true"><i style="left:${delta<0?50-width:50}%;width:${width}%"></i></div>
              <b>${dayPercent(delta)}</b>
            </div>
          </div>`;
        }).join("")}</figure>`;
    }
    function windowPanel(label,title,description,groups,finding){
      return `<article class="day-panel">
        <div class="day-heading"><h2><span>${label}</span>${title}</h2>
          <div>${int(groups[0].customers)} free · ${int(groups[1].customers)} paid</div>
        </div>
        <p class="day-context">${description}</p>
        <div class="day-plots">
          ${graph(groups,"day_orders","Daytime orders",int)}
          ${graph(groups,"day_aov","Average order value",money)}
        </div>
        <p class="day-result"><b>What happened</b> ${finding}</p>
      </article>`;
    }
    const diff=g=>int(Math.abs(g.after.day_orders-g.before.day_orders));
    const total=groups=>int(groups[0].customers+groups[1].customers);
    return {
      type:"Daytime orders only · 4 AM to midnight IST",
      question:"Did night buyers order more during the day?",
      setup:"We followed customers who tried night delivery. We compared their daytime orders and average basket value before and after two milestones. Free and ₹25 refer to their night delivery fee.",
      verdict:"Little change overall.",
      conclusion:`The clearest increase was in the free group. Daytime orders rose <b>${pct(change(first[0],"day_orders"))}</b> in the month after their first night order, but their average basket got smaller.`,
      takeaway:"Customers chose to try night delivery. We can’t tell whether free delivery caused the increase.",
      panels:windowPanel("5.1","Before and after launch",
        `We compared the same ${total(launch)} night buyers over two eight-week periods, 3 Aug–27 Sep and 28 Sep–22 Nov 2026.`,
        launch,`The free group placed ${diff(launch[0])} more daytime orders and the paid group placed ${diff(launch[1])} fewer. Both averaged about ₹575 per order after launch.`)+
        windowPanel("5.2","Before and after the first night order",
        `For ${total(first)} buyers with complete records, we compared 28 days on each side of their first night order. We left out that entire date.`,
        first,`The free group placed ${diff(first[0])} more daytime orders and the paid group placed ${diff(first[1])} fewer. Average order value fell in both groups.`),
      method:`Only delivered orders placed from 04:00 through 23:59 IST count. Night orders identify the buyers and their first night purchase. They never enter the daytime totals or average order values. Each customer stays in the same group on both sides of a comparison, including weeks with zero orders.\n5.1 includes everyone who ordered at night during the launch period. For 5.2, the first night order had to be on or before 25 October 2026 to allow 28 full days of follow-up. Some of the 28 days before that first order may be after launch. Compare each group with itself because the windows and group sizes differ.\nAverage order value is daytime GMV divided by daytime deliveries. Changes use unrounded values. Each bar starts at zero in the centre, with decreases to the left and increases to the right. All four charts share a scale from −${scale}% to +${scale}%.`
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
        <p class="study-takeaway">${study.takeaway}</p>
      </div>
    </div>
    ${study.panels||`<article class="study-results">
      <div class="result-title"><h2>What happened</h2><p>${study.result}</p></div>
      <div class="study-columns">${study.graph||trend(study.chart)}<div>${study.table}<p class="table-note">${study.note}</p></div></div>
    </article>`}
    <details class="study-method"><summary>How we measured this</summary>
      ${study.panels?"":`<p>Before launch covers 3 August–27 September 2026. After launch covers 28 September–22 November 2026. Night orders were placed from midnight to 4 AM IST. Average basket is total GMV divided by delivered orders.</p>`}
      ${study.method.split("\n").map(p=>`<p>${p}</p>`).join("")}
    </details>`;
    if(!study.chart)return;
    const buttons=$("study-view").querySelectorAll(".inspect-point");
    const {labels,series,format,groups=customerGroups}=study.chart;
    function inspect(index){
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
      $("study-view").querySelector(".week-readout").innerHTML=`<b>${labels[index]}</b>${series.map((line,i)=>
        `<span class="series-${i} marker">${groups[i]} <b>${format(line[index])}</b></span>`).join("")}`;
    }
    buttons.forEach((b,i)=>{
      b.onmouseenter=b.onfocus=b.onclick=()=>inspect(i);
    });
    inspect(study.chart.initial??0);
  }

  function render(){
    const studies=[["Delivery fees",feeIcon,feeStudy],["Repeat orders",repeatIcon,habitReport],
      ["Delivery issues",clockIcon,serviceReport],["Basket value",basketIcon,basketReport],
      ["Day orders",dayIcon,daytimeStudy]];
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
      const report=studies[index][2](groups);
      root.querySelector(".study-dates").hidden=Boolean(report.panels);
      showReport(report);
    }
    buttons.forEach((b,i)=>b.onclick=()=>select(i));
    const requested=document.body.dataset.study||new URLSearchParams(location.search).get("study");
    select(Number.isInteger(+requested)&&studies[+requested-1]?+requested-1:0);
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
    if(/experiment\s*0?5\b/.test(q)){
      const line=key=>arms.map((a,i)=>{
        const {before,after}=a[key];
        return names[i]+": "+int(before.day_orders)+" → "+int(after.day_orders)+" daytime orders, average basket "+money(before.day_aov)+" → "+money(after.day_aov)+".";
      }).join("\n");
      return {kind:"Observed",window:"calendar",label:"Daytime comparisons",path:"output/Experiment_5_Daytime_Orders_AOV.csv",
        body:"5.1 · Eight weeks before and after launch\n"+line("calendar")+"\n\n5.2 · 28 days before and after each buyer’s first night order, excluding that date\n"+line("event")+"\nThese comparisons cannot establish causation."};
    }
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
