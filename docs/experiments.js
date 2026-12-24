/* The dashboard uses aggregate order and customer data only. */
const habitStudy = (() => {
  const {calendar:c, event:e} = habitData;
  const rate=(x,n=e.customers)=>pct(100*x/n);
  const freq=x=>x.toFixed(3);
  const start=r=>new Date(r.start+"T00:00:00Z").toLocaleDateString("en-GB",
    {day:"numeric",month:"short",timeZone:"UTC"});
  const question="Did customers keep ordering after their first night order?";

  function weeks(title,rows) {
    return `<div class="habit-weeks"><h3>${title}</h3>
      <div class="habit-row habit-head"><span>Week of</span><span>Day + night</span><span>Orders/user</span><span>Active</span></div>
      ${rows.map(r=>`<div class="habit-row">
        <span>${start(r)}</span>
        <div class="habit-track" title="${int(r.day)} day orders and ${int(r.night)} night orders">
          <i style="width:${100*r.day/r.customers}%"></i><i style="width:${100*r.night/r.customers}%"></i>
        </div><b>${freq(r.per_customer)}</b><span>${r.active_pct.toFixed(1)}%</span>
      </div>`).join("")}</div>`;
  }

  const {arms:{free_delivery:free,control:paid},effects}=habitData;
  const arms=[free,paid], names=["Free","Paid ₹25"];
  const legend='<div class="fee-legend"><span>Free delivery</span><span>Paid ₹25</span></div>';
  const growth=g=>pct(100*(g.calendar.after.frequency/g.calendar.before.frequency-1));
  const nightShare=r=>100*r.night_buyers/r.customers;
  const days=i=>"Days "+(7*i+1)+"–"+(7*i+7);

  // The labels and exact values are also available as text next to each plot.
  function plot(title,labels,series,ticks,format){
    const x=i=>51+i*398/(labels.length-1);
    const y=v=>157-137*(v-ticks[0])/(ticks.at(-1)-ticks[0]);
    const lines=series.map((values,j)=>{
      const points=values.map((v,i)=>x(i)+","+y(v)).join(" ");
      return `<g class="fee-line fee-${j}"><polyline points="${points}"/>`+
        values.map((v,i)=>`<g><title>${names[j]} · ${labels[i]} · ${format(v)}</title>`+
          (j?`<rect x="${x(i)-4}" y="${y(v)-4}" width="8" height="8"/>`
            :`<circle cx="${x(i)}" cy="${y(v)}" r="4.5"/>`)+"</g>").join("")+"</g>";
    }).join("");
    return `<svg class="fee-plot" viewBox="0 0 478 192" role="img" aria-label="${title}">
      ${ticks.map(v=>`<path d="M45 ${y(v)}H460"/><text x="39" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("")}
      ${labels.map((l,i)=>`<text x="${x(i)}" y="181" text-anchor="middle">${l}</text>`).join("")}
      ${lines}</svg>`;
  }

  function phase(title,offset,ticks){
    const rows=arms.map(a=>a.calendar.rows.slice(offset,offset+8));
    const dates=rows[0].map(r=>start(r).replace("Sept","Sep"));
    const series=rows.map(rs=>rs.map(r=>r.per_customer));
    return `<div><h3>${title}</h3>
      ${plot(title+" · weekly orders per buyer",dates,series,ticks,freq)}
      ${tab(["Week of",...names,"Free − paid"],dates.map((d,i)=>[d,freq(series[0][i]),
        freq(series[1][i]),freq(series[0][i]-series[1][i])]))}</div>`;
  }

  function returns(label,key){
    return `<div class="fee-pair"><h3>${label}</h3>${arms.map(({event:g},i)=>{
      const count=g.after[key],share=rate(count,g.customers);
      return `<div class="fee-bar fee-${i}"><span>${names[i]}</span><div><i style="width:${share}"></i></div>
        <b>${share}</b><span>${int(count)} buyers</span></div>`;
    }).join("")}</div>`;
  }

  function effectTable(){
    const measures=[
      ["any_night","Tried night delivery",true],
      ["repeat_night","2+ night orders",true],
      ["multiple_weeks","Night orders in 2+ different weeks",true],
      ["night_orders","Night orders per user"],
      ["day_orders","Day orders per user"],
      ["all_orders","All orders per user"]
    ];
    return tab(["8 weeks since launch",...names,"Free − paid","95% interval","p-value","Significant?"],
      measures.map(([key,label,isRate])=>{
        const m=effects[key], fmt=isRate?pct:freq;
        const delta=v=>(v>0?"+":"")+(isRate?v.toFixed(2):freq(v));
        return [label,fmt(m.free),fmt(m.control),delta(m.difference)+(isRate?" pp":""),
          delta(m.ci95_low)+" to "+delta(m.ci95_high),m.p<.001?"&lt;0.001":m.p.toFixed(3),
          m.p<.05?"Yes":"No"];
      }));
  }

  function feeStudy(){
    const weeks=arms.map(a=>a.event.rows.slice(4));
    const shares=weeks.map(rs=>rs.map(nightShare));
    const margin=i=>(shares[0][i]-shares[1][i]).toFixed(2);
    const weekly=arms.map(a=>a.assigned.rows.slice(8).map(r=>1000*r.night/r.customers));
    const multiple=effects.multiple_weeks;
    return `<article class="fee-study">
      <span class="kicker">01A &nbsp; / &nbsp; NIGHT BUYERS</span>
      <h2>Free vs paid delivery before and after launch</h2>
      <p>Weekly orders per buyer include both day and night deliveries, including weeks with zero orders. Before 28 September, the labels refer to the groups customers later joined.</p>
      <div class="fee-cards">${arms.map((a,i)=>`<div class="fee-${i}"><b>${names[i]} · ${int(a.calendar.customers)} night buyers</b>
        <strong>${freq(a.calendar.before.frequency)} → ${freq(a.calendar.after.frequency)} <em>+${growth(a)}</em></strong>
        <small>Average weekly active share &nbsp; ${pct(a.calendar.before.active_pct)} → ${pct(a.calendar.after.active_pct)}</small></div>`).join("")}</div>
      ${legend}
      <div class="habit-grid fee-phases">
        ${phase("Before launch · 3 Aug – 27 Sep",0,[0.40,0.42,0.44,0.46])}
        ${phase("After launch · 28 Sep – 22 Nov",8,[0.75,0.80,0.85,0.90,0.95])}
      </div>
      <p class="note">Each plot uses its own vertical scale to show weekly changes. The table shows orders per buyer. Differences use unrounded values.</p>
      <div class="summary">By the final week, the two groups averaged almost the same number of orders per buyer, ${freq(free.calendar.rows[15].per_customer)} with free delivery and ${freq(paid.calendar.rows[15].per_customer)} with paid delivery. These buyers chose to order at night. The randomized comparison below includes everyone.</div>
    </article>
    <article class="fee-study">
      <span class="kicker">01B &nbsp; / &nbsp; FIRST NIGHT ORDER</span>
      <h2>How many came back in the next 28 days?</h2>
      <p>We followed ${int(free.event.customers)} free and ${int(paid.event.customers)} paid buyers whose first night order was by 25 October. Day 1 starts the next calendar day in IST. Each bar uses the full group as its denominator.</p>
      <div class="habit-grid fee-pairs">
        ${returns("Ordered again at any hour","any_order")}
        ${returns("Ordered again at night","any_night")}
        ${returns("Ordered at night in 2+ weeks","two_night_weeks")}
        ${returns("Ordered at night in all 4 weeks","every_night_week")}
      </div>
      <div class="habit-grid fee-follow">
        <div><h3>Buyers returning at night each week (%)</h3>${legend}
          ${plot("Night buyers returning by week (%)",[0,1,2,3].map(days),shares,[28,30,32,34,36,38],pct)}</div>
        <div><h3>Distinct night buyers by week</h3>
          ${tab(["Follow-up",...names],weeks[0].map((_,i)=>[days(i),...weeks.map(rs=>int(rs[i].night_buyers)+" · "+pct(nightShare(rs[i])))]))}
          <p class="note">Each buyer counts once per week and can return in several weeks. The gap narrowed from ${margin(0)} to ${margin(3)} percentage points.</p></div>
      </div>
    </article>
    <article class="fee-study">
      <span class="kicker">01C &nbsp; / &nbsp; RANDOMIZED FEE TEST</span>
      <h2>Did free delivery increase repeat ordering?</h2>
      <p>Zippto assigned ${int(free.assigned.customers)} customers to free night delivery and ${int(paid.assigned.customers)} to the ₹25 fee. All ${int(free.assigned.customers+paid.assigned.customers)} count here, including customers who never ordered.</p>
      <div class="habit-grid fee-follow">
        <div><h3>Night orders per 1,000 assigned users</h3>${legend}
          ${plot("Night orders per 1,000 assigned users",c.rows.slice(8).map(r=>start(r).replace("Sept","Sep")),weekly,[70,80,90,100,110],v=>v.toFixed(2))}</div>
        <div class="fee-verdict"><small>Night purchases in at least two separate weeks</small>
          <strong>+${multiple.difference.toFixed(2)} percentage points</strong>
          <p>${pct(multiple.free)} of the free group and ${pct(multiple.control)} of the paid group ordered at night in multiple weeks. By week 8, the groups placed ${weekly[0][7].toFixed(2)} and ${weekly[1][7].toFixed(2)} night orders per 1,000 users respectively.</p>
          <p>Free delivery increased repeat ordering during the trial. We do not know whether that effect would last after the fee returns.</p></div>
      </div>
      <div class="scroll">${effectTable()}</div>
      <p class="note">Differences and 95% confidence intervals use free minus paid. Percentage differences use percentage points (pp). Two-sided Welch tests use one observation per assigned customer. Significance uses p &lt; 0.05 for each comparison, without adjustment for multiple tests.</p>
    </article>`;
  }

  // Both periods use the complete randomized groups, including people with zero orders.
  function comparison(metrics){
    return ["free_delivery","control"].map((arm,i)=>{
      const customers=i?metrics.checks.control_n:metrics.checks.free_n;
      function period(time){
        const row=band=>metrics.cube[["All",time,band,arm].join("|")];
        const [orders,gmv,,,,,,contribution]=row("all");
        const [night=0,nightGMV=0,,,,,,nightContribution=0]=row("night")||[];
        return {
          orders, frequency:orders/customers/8, aov:gmv/orders, weekly:gmv/customers/8,
          day:(orders-night)/customers/8, nightFrequency:night/customers/8,
          contribution:contribution/customers, night, nightAov:night?nightGMV/night:null,
          nightContribution:nightContribution/customers
        };
      }
      return {label:names[i],customers,before:period("pre"),after:period("post")};
    });
  }

  const metricsList=()=>[
    ["orders","Total orders",int],
    ["frequency","Orders per customer each week",freq],
    ["aov","Average order value (AOV)",money],
    ["weekly","Weekly basket spend per customer",money],
    ["day","Day orders per customer each week",freq],
    ["nightFrequency","Night orders per customer each week",freq],
    ["contribution","8-week contribution per customer",money]
  ];
  function change(group,key){
    const diff=100*(group.after[key]/group.before[key]-1);
    return (diff>0?"+":"")+pct(diff);
  }

  function comparisonCard(groups,key,title,unit,format,explanation){
    const maximum=Math.max(...groups.flatMap(g=>[g.before[key],g.after[key]]));
    return `<article class="quick-card" data-metric="${key}">
      <h3>${title}</h3><p class="quick-unit">${unit}</p>
      ${groups.map((g,i)=>`<div class="quick-group series-${i}">
        <div class="quick-name"><b>${g.label}</b><span>${change(g,key)}</span></div>
        ${["before","after"].map((period,j)=>{
          const v=g[period][key];
          return `<div class="quick-row ${period}">
            <span>${j?"After":"Before"}</span>
            <div aria-hidden="true"><i style="width:${100*v/maximum}%"></i></div>
            <b>${format(v)}</b></div>`;
        }).join("")}
      </div>`).join("")}
      <p class="quick-explain">${explanation}</p></article>`;
  }

  function exactFigures(groups){
    const [a,b]=groups;
    const rows=metricsList().map(([key,label,fmt])=>[label,...groups.flatMap(g=>[fmt(g.before[key]),fmt(g.after[key])]),
      ...groups.map(g=>g.before[key]?change(g,key):"—")]);
    return `<details class="exp-extra"><summary>See all four sets of numbers and how we calculated them</summary>
      <p>Each period covers eight weeks. Before launch, neither group had night delivery. The labels show the offer each customer received from 28 September.</p>
      <div class="scroll" tabindex="0" aria-label="Before and after results">
      ${tab(["All hours","Free before","Free after","Paid before","Paid after","Free change","Paid change"],rows)}</div>
      <p><b>Free delivery</b> · ${int(a.customers)} assigned customers &nbsp; <b>₹25 delivery</b> · ${int(b.customers)} assigned customers. Everyone counts, even if they placed zero orders.</p>
      <p>Weekly frequency divides delivered orders by assigned customers and eight weeks. Average order value divides total basket value (GMV) by delivered orders. Weekly basket spend uses GMV per assigned customer per week. Basket values exclude delivery fees and use prices before discounts and refunds.</p>
      <p>Contribution is 22% of basket value after discounts, plus delivery fees, less rider and packaging costs. It excludes shared night store costs and overhead. Each percentage compares a group with its own starting value, using unrounded numbers.</p>
    </details>`;
  }

  function deliveryExperiment(metrics){
    const groups=comparison(metrics),[a,b]=groups;
    const extra=Math.round((a.after.frequency-b.after.frequency)*800);
    const gap=b.after.contribution-a.after.contribution;
    const nightLift=100*(b.after.nightContribution/a.after.nightContribution-1);
    return `<div class="quick-report">
      <div class="quick-verdict">
        <div><small>THE RESULT &nbsp; / &nbsp; ALL ORDERS</small>
        <h2>Free delivery brought more orders. The ₹25 fee left Zippto with more money.</h2>
        <p>For every 100 customers, the free group placed about <b>${extra} more orders</b> over eight weeks. Those extra orders didn’t cover the fees Zippto gave up.</p></div>
        <div class="quick-highlight"><small>PAID GROUP ADVANTAGE</small><strong>+${money(gap)}</strong>
        <span>per customer over eight weeks, before shared store costs</span></div>
      </div>
      <p class="quick-setup">Zippto randomly split customers into two groups. For night orders, ${int(a.customers)} qualified for free delivery and ${int(b.customers)} faced a ₹25 fee. We counted everyone, even people who ordered nothing.</p>
      <div class="quick-dates"><b>All orders · day and night</b><span>Before &nbsp; 3 Aug – 27 Sep</span><span>After &nbsp; 28 Sep – 22 Nov 2026</span></div>
      <div class="quick-grid">
        ${comparisonCard(groups,"frequency","Did people order more often?","Orders per 100 customers each week",v=>(100*v).toFixed(1),
          "Yes, in both groups. With free delivery, 100 customers placed about 10 more orders a week than before. With the fee, they placed about 8 more.")}
        ${comparisonCard(groups,"aov","Did people buy bigger baskets?","Average value of one order",money,
          "No. Both groups spent less per order after launch. The final averages were less than ₹1 apart.")}
        ${comparisonCard(groups,"weekly","Did people spend more each week?","Basket value per customer each week",money,
          "Yes. More frequent orders made up for smaller baskets. The free group spent more each week.")}
        ${comparisonCard(groups,"contribution","Which group earned Zippto more?","Contribution per customer over eight weeks",money,
          "The paid group. This is what remained after discounts, rider costs and packaging, before shared store costs.")}
      </div>
      <article class="quick-night">
        <div><small>NIGHT ORDERS ONLY &nbsp; / &nbsp; MIDNIGHT TO 4 AM IST</small>
          <h3>Why did the fee matter?</h3>
          <p>Night baskets were worth about the same. The paid group generated <b>${pct(nightLift)} more night contribution per customer</b> over eight weeks.</p>
        </div>
        <div>${tab(["After launch","Free","Paid ₹25"],[
          ["Night orders",...groups.map(g=>int(g.after.night))],
          ["Average basket",...groups.map(g=>money(g.after.nightAov))],
          ["Contribution per customer",...groups.map(g=>money(g.after.nightContribution))]
        ])}</div>
      </article>
      <p class="summary"><b>Decision</b> &nbsp; Keep the ₹25 fee if the goal is higher contribution. Free delivery increased order volume during the trial. We don’t know whether people would keep ordering as often once the offer ends.</p>
      ${exactFigures(groups)}
      <details class="exp-extra exp-returns"><summary>Explore repeat orders after the first night purchase</summary>
        <p>The buyer charts below follow only people who tried night delivery. Their averages differ from the full-group results above. The randomized results in 01C include everyone.</p>
        ${returnStudy()}
      </details>
    </div>`;
  }

  // A new experiment needs a label, a question and its own report renderer.
  const experiments=[
    {label:"Experiment 1",question:"Was free night delivery worth it?",report:deliveryExperiment}
  ];
  function render(){
    const root=$("test");
    root.innerHTML=`<div class="exp-menu"><span class="kicker">EXPERIMENTS</span>
      ${experiments.map((x,i)=>`<button type="button" data-experiment="${i}" aria-controls="experiment-report">${x.label}</button>`).join("")}
      <span class="exp-time">2 min read</span></div><div id="experiment-report"></div>`;
    const buttons=root.querySelectorAll("[data-experiment]");
    function select(index,scroll){
      const study=experiments[index];
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
      $("experiment-report").innerHTML=`<h1>${study.question}</h1>${study.report(data)}`;
      if(scroll)root.scrollIntoView({block:"start"});
    }
    buttons.forEach((b,i)=>b.onclick=()=>select(i,true));
    select(0,false);
  }

  function returnStudy(){
    const {existing:k}=c, after=e.after;
    const cards=[
      ["Returned at any hour",after.any_order],
      ["Ordered again at night",after.any_night],
      ["Night orders in 2+ weeks",after.two_night_weeks],
      ["Night orders in all 4 weeks",after.every_night_week]
    ];
    return `<div class="habit">
      <span class="kicker">EXPERIMENT 01 &nbsp; / &nbsp; CUSTOMER FREQUENCY &nbsp; / &nbsp; ALL FOUR CITIES</span>
      <h2>${question}</h2>
      <p>Most came back at night within 28 days. Only ${rate(after.every_night_week)} ordered at night in all four weeks that followed.</p>
      ${feeStudy()}
      <article>
        <span class="kicker">BOTH GROUPS COMBINED</span>
        <h2>Weekly ordering before and after launch</h2>
        <p class="note">The same ${int(c.customers)} night buyers appear in all 16 weeks, including weeks when they placed zero orders. Active means at least one delivery that week.</p>
        <div class="habit-summary">
          <div><small>Orders per customer per week</small><strong>${freq(c.before.frequency)} → ${freq(c.after.frequency)}</strong></div>
          <div><small>Average weekly active share</small><strong>${pct(c.before.active_pct)} → ${pct(c.after.active_pct)}</strong></div>
          <div><small>Day orders per customer per week</small><strong>${freq(c.before.daytime)} → ${freq(c.after.daytime)}</strong></div>
        </div>
        <div class="habit-key"><span>Day · 04:00–24:00</span><span>Night · 00:00–04:00 IST</span></div>
        <div class="habit-grid">${weeks("Before launch · 3 Aug – 27 Sep",c.rows.slice(0,8))}
          ${weeks("After launch · 28 Sep – 22 Nov",c.rows.slice(8))}</div>
        <p class="note">Of these buyers, ${int(k.customers)} also ordered before launch. Their weekly average rose from ${freq(k.before.frequency)} to ${freq(k.after.frequency)}. Their daytime average fell to ${freq(k.after.daytime)}.</p>
      </article>
      <article>
        <h2>Who returned after their first night order?</h2>
        <p class="note">For ${int(e.customers)} buyers who first ordered at night by 25 Oct, we observed four full weeks on each side. We excluded the first order’s entire calendar day in IST.</p>
        <div class="habit-outcomes">${cards.map(([label,n])=>`<div><small>${label}</small><strong>${rate(n)}</strong><span>${int(n)} buyers</span></div>`).join("")}</div>
        <div class="scroll">${tab(["After first night","Active at any hour","Active at night","Orders per customer"],
          e.rows.slice(4).map((r,i)=>["Days "+(i*7+1)+"–"+(i*7+7),rate(r.active),rate(r.night_buyers),freq(r.per_customer)]))}</div>
        <p>Weekly orders per buyer rose from ${freq(e.before.frequency)} in the previous four weeks to ${freq(after.frequency)} in the next four. Daytime frequency moved from ${freq(e.before.daytime)} to ${freq(after.daytime)}.</p>
      </article>
      <div class="summary"><b>What we can conclude</b> &nbsp; Repeat night purchases were common. Few customers ordered at night every week. Customers chose to try the service, so this comparison cannot establish that the launch caused a lasting habit.</div>
    </div>`;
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
      return {body:body+"\nThese figures describe night buyers only. See Experiment 1 for the full randomized comparison.",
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
