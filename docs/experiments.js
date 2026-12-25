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
        return {days,orders:orders/customers,frequency:orders/customers/8,
          basket:gmv/orders,contribution:contribution/customers};
      }
      return {customers,before:period("pre"),after:period("post")};
    });
  }

  function comparisonBars(groups,key,format){
    const max=Math.max(...groups.flatMap(g=>[g.before[key],g.after[key]]));
    function row(group,index){
      return `<div class="order-pair">
        <div class="order-label"><b>${index?"₹25 fee":"Free"}</b>
          <span>+${(100*(group.after[key]/group.before[key]-1)).toFixed(1)}%</span>
        </div>
        <div>${["before","after"].map(period=>{
          const value=group[period][key];
          return `<div class="order-line ${period}"><span class="period">${period==="before"?"Before":"After"}</span>
            <div><i style="width:${100*value/max}%"></i></div>
            <strong>${format(value)}</strong></div>`;
        }).join("")}</div>
      </div>`;
    }
    return groups.map(row).join("");
  }

  function deliveryReport(metrics){
    const groups=comparison(metrics);
    const [a,b]=groups;
    const gap=b.after.contribution-a.after.contribution;
    const rupees=value=>"₹"+int(value);
    return `<h1>Was free night delivery worth it?</h1>
      <p>Zippto randomly assigned ${int(a.customers+b.customers)} customers to free or ₹25 night delivery.</p>
      <figure>
        <figcaption>Weekly orders per 100 customers</figcaption>
        <span class="chart-scope">Day + night · 8 weeks before and after launch</span>
        ${comparisonBars(groups,"frequency",v=>(v*100).toFixed(1))}
      </figure>
      <div class="order-facts">
        <div>
          <h2>Average basket</h2>
          <span>Before → after launch</span>
          ${groups.map((g,i)=>`<div><span>${i?"₹25 fee":"Free"}</span><b>${rupees(g.before.basket)} → ${rupees(g.after.basket)}</b></div>`).join("")}
        </div>
        <div>
          <h2>What Zippto kept</h2>
          <span>Per user over 8 weeks</span>
          ${groups.map((g,i)=>`<div><span>${i?"₹25 fee":"Free"}</span><b>${money(g.after.contribution)}</b></div>`).join("")}
        </div>
      </div>
      <div class="experiment-decision">
        <h2>Keep the ₹25 fee.</h2>
        <p>The extra orders didn’t cover the lost fees. Zippto kept <b>${money(gap)} more per customer</b> with paid delivery, before shared store costs.</p>
      </div>`;
  }

  function activityReport(metrics){
    const groups=comparison(metrics);
    const repeat=habitData.effects.multiple_weeks;
    const changes=(field,format)=>groups.map((g,i)=>
      `<div><span>${i?"₹25 fee":"Free"}</span><b>${format(g.before[field])} → ${format(g.after[field])}</b></div>`).join("");
    return `<h1>Did ordering become a habit?</h1>
      <p>Same ${int(groups[0].customers+groups[1].customers)} customers as Experiment 1. We counted purchase days. App visits weren’t tracked.</p>
      <figure>
        <figcaption>Days with a purchase per customer</figcaption>
        <span class="chart-scope">Day + night · 8 weeks before and after launch</span>
        ${comparisonBars(groups,"days",v=>v.toFixed(2))}
      </figure>
      <div class="order-facts">
        <div><h2>Orders per user</h2><span>Before → after launch</span>
          ${changes("orders",v=>v.toFixed(2))}</div>
        <div><h2>Average basket</h2><span>Before → after launch</span>
          ${changes("basket",v=>"₹"+int(v))}</div>
      </div>
      <div class="experiment-decision">
        <h2>More orders, smaller baskets.</h2>
        <p><b>${pct(repeat.free)} of the free group</b> ordered at night in 2+ weeks, versus <b>${pct(repeat.control)} with the fee</b>. A lasting habit is still unproven.</p>
      </div>`;
  }

  const studies=[deliveryReport,activityReport];
  function render(){
    const root=$("test");
    root.innerHTML=`<article class="experiment-brief">
      <div class="study-menu" role="group" aria-label="Choose experiment">
        ${studies.map((_,i)=>`<button type="button" aria-controls="study-view">Experiment ${i+1}</button>`).join("")}
      </div><div id="study-view" aria-live="polite"></div>
    </article>`;
    const buttons=root.querySelectorAll(".study-menu button");
    function select(index){
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
      $("study-view").innerHTML=studies[index](data);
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
