/* Only anonymized weekly counts from habit.py reach the browser. */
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

  function render(){
    const {existing:k}=c, after=e.after;
    const cards=[
      ["Returned at any hour",after.any_order],
      ["Ordered again at night",after.any_night],
      ["Night orders in 2+ weeks",after.two_night_weeks],
      ["Night orders in all 4 weeks",after.every_night_week]
    ];
    $("test").innerHTML=`<div class="habit">
      <span class="kicker">EXPERIMENT 01 &nbsp; / &nbsp; CUSTOMER FREQUENCY &nbsp; / &nbsp; ALL FOUR CITIES</span>
      <h1>${question}</h1>
      <p>Most came back at night within 28 days. Only ${rate(after.every_night_week)} ordered at night in all four weeks that followed.</p>
      <article>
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

  function explore(window="calendar"){
    const event=window==="event", group=habitData[window];
    $("f-history").innerHTML=`<article><div class="title"><h2>Weekly order frequency</h2>
      <select aria-label="Comparison window" id="habit-window">
      <option value="calendar">8 weeks around launch</option><option value="event">4 weeks around first night</option></select></div>
      <p class="note">${int(group.customers)} customers, including inactive weeks. ${event?"Weeks −1 and +1 cover the seven days immediately before and after the first night order date. That date is excluded.":"Each row covers seven days from the listed Monday in 2026. Night service started on 28 September."}</p>
      <div class="scroll">${tab([event?"Relative week":"Week of","Active buyers","Day orders","Night orders","Total orders","Orders per buyer","Ordering days per buyer"],
        group.rows.map(r=>[event?(r.week>0?"+":"")+r.week:start(r),int(r.active),int(r.day),int(r.night),int(r.orders),freq(r.per_customer),freq(r.ordering_days_per_customer)]))}</div></article>`;
    $("habit-window").value=window;
    $("habit-window").onchange=ev=>explore(ev.target.value);
  }

  function answer(q){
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
