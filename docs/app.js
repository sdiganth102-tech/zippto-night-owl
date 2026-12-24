"use strict";
const $=s=>document.getElementById(s);
const int=x=>Number(x).toLocaleString('en-IN',{maximumFractionDigits:0});
const money=x=>(x<0?"−":"")+"₹"+Math.abs(x).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=x=>x.toFixed(2)+"%";
const short=x=>Math.abs(x)>=1e7?"₹"+(x/1e7).toFixed(2)+" Cr":Math.abs(x)>=1e5?"₹"+(x/1e5).toFixed(2)+" L":money(x);
const opt=(k,t)=>`<option value="${k}">${t}</option>`;
let data,cities,exportRows,context={},planner;
const weeks=Array.from({length:16},(_,i)=>String(i+1));
const labels={full:"All 16 weeks",pre:"Before launch · W1–8",post:"Since launch · W9–16"};
const date=w=>new Date(Date.UTC(2026,7,3+(w-1)*7)).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
weeks.forEach(w=>labels[w]="W"+w+" · "+date(w));
const metrics=["Orders","GMV","Average order value","Margin / order","Repeat rate","On time","Net GMV","Refund rate","Total contribution","Buyers"];
const fmt=[int,money,money,money,pct,pct,money,pct,money,int];
function find(place,time,band,arm){
  const v=data.cube[[place,time,band,arm].join("|")];
  if(!v)return null;
  const [n,g,c,t,b,r,f]=v;
  return [n,g,g/n,c/n,100*r/b,100*t/n,g-f,100*f/g,c,b];
}
const tile=(title,value,note="",style="",hero="")=>`<div class="tile ${hero}"><span>${title}</span><strong class="${style}">${value}</strong><small>${note}</small></div>`;
const tab=(heads,rows)=>`<table><thead><tr>${heads.map(x=>"<th>"+x+"</th>").join("")}</tr></thead><tbody>${rows.map(r=>"<tr>"+r.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("")}</tbody></table>`;
function page(id){
  document.querySelectorAll("main section").forEach(s=>s.hidden=s.id!==id);
  document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===id));
}
function stores(){
  $("store").innerHTML=opt("All","All stores")+(data.stores[$("city").value]||[]).map(x=>opt(x,x)).join("");
  $("store").disabled=$("city").value==="All";
}
function reset(){
  $("city").value="All";stores();$("period").value="post";$("arm").value="both";$("band").value="night";$("measure").value="0";render();
}
function render(){
  const [city,store,time,band,arm]=["city","store","period","band","arm"].map(x=>$(x).value);
  const place=store==="All"?city:store;
  const m=find(place,time,band,arm);
  const notes=m?["Delivered",money(m[1]),"Gross basket",money(m[8])+" total",int(m[9])+" buyers","Within promise"]:[];
  $("metrics").innerHTML=["Orders","GMV","AOV","Margin / order","Repeat rate","On time"].map((t,i)=>
    tile(t,m?(i===1?short(m[i]):fmt[i](m[i])):"—",notes[i]||"",i===3&&m?(m[i]<0?"neg":"pos"):"",i===3?"hero":"")).join("");
  const v=data.cube[[place,time,band,arm].join("|")];
  $("insight").textContent=m?`${place==="All"?"All cities":place}  ·  ${labels[time]}     |     Contribution before night store costs: ${money(v[7]/v[0])} per order. Allocated store cost: ${money(v[8]/v[0])}. Net GMV: ${money(m[6])}.`:
    "No deliveries match this selection. Night service began in week 9 at enabled stores only.";
  const wr=time==="full"?weeks:time==="pre"||Number(time)<=8?weeks.slice(0,8):weeks.slice(8);
  const k=Number($("measure").value);
  const series=wr.map(w=>find(place,w,band,arm)?.[k]??null);
  const hi=Math.max(0,...series),lo=Math.min(0,...series),range=hi-lo||1;
  const zero=16+58*hi/range;
  $("trend").innerHTML=series.every(x=>x===null)?'<span class="empty">No matching weeks</span>':series.map((x,i)=>{
    const w=wr[i],h=58*Math.abs(x)/range;
    const value=x===null?"—":k===1||k===6||k===8?(Math.abs(x)>=1e5?(x/1e5).toFixed(1)+"L":(x/1000).toFixed(1)+"k"):k===0||k===9?int(x):x.toFixed(1);
    const full=labels[w]+" · "+(x===null?"No orders":fmt[k](x));
    return `<button class="bar ${x<0?'down':''} ${w===time?'selected':''}" data-week="${w}" aria-label="${full}" title="${full}" style="--zero:${zero}%"><i style="height:${h}%;top:${x<0?zero:zero-h}%"></i><b style="top:${x<0?zero+h+1:zero-h-11}%">${value}</b><span>W${w}</span></button>`;
  }).join("");
  $("tip").textContent=(wr.length===16?"All weeks. ":wr[0]==="1"?"Before launch. ":"After launch. ")+(weeks.includes(time)?"Selected week highlighted. ":"")+"Select a bar to inspect that week. L = lakh, k = thousand.";
  document.querySelectorAll("[data-week]").forEach(b=>b.onclick=()=>{$("period").value=b.dataset.week;render()});
  const entities=city==="All"?cities:store==="All"?data.stores[city]:[store];
  const list=entities.map(id=>[id,find(id,time,band,arm)]).filter(r=>r[1]).sort((a,b)=>b[1][3]-a[1][3]);
  const max=Math.max(.01,...list.map(r=>Math.abs(r[1][3])));
  $("rankTitle").textContent=city==="All"?"Cities":"Stores in "+city;
  $("ranking").innerHTML=list.map(([id,r])=>`<button class="rank" data-detail="${id}" ${store!=="All"?"disabled":""}><span>${id}${store==="All"?" ↗":""}</span><span class="track"><i class="${r[3]<0?"down":""}" style="width:${100*Math.abs(r[3])/max}%"></i></span><b class="${r[3]<0?"neg":"pos"}">${money(r[3])}</b></button>`).join("")||"No matching locations";
  $("tableTitle").textContent=store!=="All"?"Store breakdown":city==="All"?"Select a city to explore stores":"Select a store to drill down";
  const heads=[city==="All"?"City":"Store","Orders","GMV","AOV","Margin / order","Repeat","On time","Refunds / GMV"];
  exportRows=[heads,...list.map(([id,r])=>[id,...[0,1,2,3,4,5,7].map(j=>r[j].toFixed(j?4:0))])];
  $("table").innerHTML=tab(heads,list.map(([id,r])=>[store==="All"?`<button class="link" data-detail="${id}">${id} ↗</button>`:id,...[0,1,2,3,4,5,7].map(j=>fmt[j](r[j]))]));
  document.querySelectorAll("[data-detail]").forEach(b=>b.onclick=()=>{
    if(city==="All"){$("city").value=b.dataset.detail;stores()}else $("store").value=b.dataset.detail;render();
  });
}
function details(){
  const cs=data.checks;
  renderFindings(data,trends,chatData);
  $("plan").innerHTML=`<span class="kicker">ALL CITIES  /  NIGHT ONLY  /  UNCHANGED SERVICE</span><h1>Four-week demand forecast</h1>
  <div class="tiles">${tile("Expected deliveries",int(cs.forecast_total),"23 Nov – 20 Dec 2026") + tile("Orders per week","3,538","Latest weekly volume")+tile("Break-even per week","5,289","At current unit economics")}</div>
  <article><h2>Planning baseline</h2><div class="scroll">${tab(["Week starting","Night orders","Observed low scenario","Observed high scenario"],data.forecast.map(x=>[x.start,int(x.orders),int(x.low_scenario),int(x.high_scenario)]))}</div>
  <p>Only eight post-launch weeks are available. A flat forecast repeats the last week. The scenarios replay the minimum and maximum weeks seen to date. Demand can fall outside that range.</p></article>
  <article><h2>Rolling one-week backtest</h2><p>Mean absolute error in orders over four predictions for weeks 13–16. Each prediction used earlier weeks only.</p>
  ${tab(["Method","Mean absolute error"],Object.entries(cs.mae).sort((a,b)=>a[1]-b[1]).map(([k,x])=>[({last:"Previous week",mean3:"Three-week mean",mean4:"Four-week mean","exp_0.5":"Exponential smoothing (0.5)"})[k],x.toFixed(2)]))}
  <p class="note">A small difference on four tests provides limited evidence. Service changes, festivals and price changes may shift demand.</p></article>`;

}
// Nearest-example intent classifier for paraphrases outside the exact metric names.
// Fit inverse document frequencies in the browser. No question leaves the device.
const inferMetric=(()=>{
  const examples=[
    ["baskets delivered","purchase volume","how many purchases","transactions"],
    ["gross merchandise value","total basket value","gross sales"],
    ["average spend per basket","typical basket","average ticket size","mean purchase value"],
    ["unit economics","money made per delivery","earnings per purchase"],
    ["came back","bought twice","return rate","came again","customer loyalty"],
    ["met the promise","punctuality","arrived within promise","timely deliveries"],
    ["sales after refunds","net sales"],["money returned","share reimbursed"],
    ["aggregate earnings","overall earnings","money lost in total"],
    ["unique shoppers","unique people","distinct purchasers"]
  ];
  const words=s=>[...new Set(s.match(/[a-z]+/g)||[])].filter(w=>!["the","a","an","is","of","to","in","per","what","for","how","many"].includes(w));
  const docs=examples.flatMap((texts,k)=>texts.map(t=>[k,words(t)]));
  const vocab=new Map();
  docs.forEach(([,ws])=>ws.forEach(w=>vocab.set(w,(vocab.get(w)||0)+1)));
  const weight=w=>Math.log(1+docs.length/vocab.get(w))**2;
  const size=ws=>Math.sqrt(ws.reduce((v,w)=>v+weight(w),0));
  return q=>{
    const tokens=words(q).filter(w=>vocab.has(w));
    if(!tokens.length)return undefined;
    const scores=examples.map(()=>0);
    docs.forEach(([k,ws])=>{
      const overlap=ws.filter(w=>tokens.includes(w)).reduce((v,w)=>v+weight(w),0);
      scores[k]=Math.max(scores[k],overlap/(size(ws)*size(tokens)));
    });
    const [a,b]=[...scores].sort((x,y)=>y-x);
    return a>.68&&a-b>.12?scores.indexOf(a):undefined;
  };
})();
function answer(raw){
  const q=raw.toLowerCase().replace(/\bbangalore\b/g,"bengaluru").replace(/\bgurgaon\b/g,"gurugram").replace(/\bbombay\b/g,"mumbai");
  if(Scenario.isScenario(q)||planner.follow(q)){
    context={};
    return planner.reply(q);
  }
  planner.clear();
  if(/forecast|predict/.test(q))return "Across all cities, the baseline is 3,538 night orders per week, or 14,152 over 23 November to 20 December. See Forecast for the backtest.";
  if(/conversion|lift|experiment|waiver/.test(q))return "Across all assigned users in weeks 9–16, free delivery raised night orders per user by 14.85% (95% interval 10.09% to 19.83%). Conversion rose 0.35 percentage points (p = 0.377). Night contribution before shared costs fell ₹12.48 per user.";
  if(/habit|daytime.*night users|night users.*day/.test(q))return "Over weeks 9–16, night buyers placed 3.439 daytime orders each versus 3.437 for everyone else. The difference was inconclusive. Customers selected themselves into night ordering.";
  if(/break.even|breakeven/.test(q))return "Network break-even at the observed night mix requires about 47.2 orders per store per night versus 32.7 observed.";
  const match=q.match(/\b(?:week\s*|w)(\d+)\b/);
  if(match&&!weeks.includes(match[1]))return "Only weeks 1 through 16 were observed.";
  if(/what if|tomorrow|yesterday|last month|\bwhy\b|weather|today|salary|address|phone|email/.test(q))return "I can look up results through 22 November 2026 and model fee changes. I cannot infer causes or retrieve personal information.";
  const matched=cities.filter(x=>q.includes(x.toLowerCase()));
  const comparison=/cities|which city|by city|each city|highest|lowest|worst|best|rank/.test(q);
  const place=matched[0]||(comparison||/all cities|network/.test(q)?"All":context.place||"All");
  const time=match?.[1]||(/before|pre.launch|first eight|first 8/.test(q)?"pre":/since|after|post.launch|last eight|last 8/.test(q)?"post":/all weeks|16 weeks|full/.test(q)?"full":context.time||"post");
  const band=/all hours|both bands|overall/.test(q)||(/night/.test(q)&&/\bday/.test(q))?"all":/night/.test(q)?"night":/\bday/.test(q)?"day":context.band||"all";
  const arm=/both groups/.test(q)?"both":/free|treatment/.test(q)?"free_delivery":/control/.test(q)?"control":context.arm||"both";
  const patterns=[/net gmv|net merchandise/,/refund/,/aov|average (?:order|basket)|basket size/,/repeat|ordered again|returning/,/on.time|punctual|within promise/,/total (?:loss|profit|contribution|margin)|lost the most (?:money|overall)|overall loss/,/margin|profit|loss|los[et]|contribution|losing|lost/,/gmv|gross merchandise/,/buyers|customers|users/,/orders?|deliveries|volume|demand/];
  const idx=patterns.findIndex(r=>r.test(q));
  const k=idx<0?(inferMetric(q)??(matched.length||match||/instead|what about|and (day|night)|control|free delivery/.test(q)?context.k:undefined)):[6,7,2,4,5,8,3,1,9,0][idx];
  if(k===undefined)return "Try asking for order volume, GMV, average order value, repeat rate, on-time rate, refunds or contribution per order. Include a city or week if you like.";
  context={place,time,band,arm,k};
  const who=arm==="both"?"both groups":arm.replace("_"," ");
  const describe=`${labels[time]} · ${band==="all"?"all hours":band} · ${who}`;
  const compareBand=/night/.test(q)&&/\bday/.test(q);
  const compareArm=/control/.test(q)&&/free|treatment/.test(q);
  const byWeek=/each week|weekly|by week|week by week|trend/.test(q);
  let list;
  if(compareBand)list=["night","day"].map(b=>[place+" · "+b,find(place,time,b,arm)]);
  else if(compareArm)list=["control","free_delivery"].map(g=>[place+" · "+g.replace("_"," "),find(place,time,band,g)]);
  else if(byWeek)list=weeks.filter(w=>time==="full"||(time==="pre"?+w<9:+w>8)).map(w=>[place+" · W"+w,find(place,w,band,arm)]);
  else list=(matched.length>1?matched:comparison?cities:[place]).map(x=>[x==="All"?"All cities":x,find(x,time,band,arm)]);
  list=list.filter(r=>r[1]);
  if(!list.length)return "No matching deliveries. Night service began in week 9.";
  if(comparison&&!byWeek)list.sort((a,b)=>(a[1][k]-b[1][k])*(/worst|lowest|negative|loss|lost|losing|least/.test(q)?1:-1));
  return metrics[k]+" · "+(compareArm?describe.split(" · ").slice(0,-1).join(" · "):describe)+"\n"+list.map(([x,r])=>x+"   "+fmt[k](r[k])).join("\n");
}
let assistant;
function addText(parent,tag,text,cls=""){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
function ask(q){
  const messages=$("messages");
  const run=/^(?:please )?(?:run|simulate|try|model)\b/i.test(q);
  const response=run?null:assistant.answer(q);
  let result=response;
  if(response){context={};planner.clear()}
  else{
    const simulation=run||Scenario.isScenario(q)||planner.follow(q.toLowerCase());
    const body=run?planner.reply(q):answer(q);
    const guide=/^(Try |I can|Only weeks|No matching|Choose |Set rupee)/.test(body);
    const forecast=/forecast|predict/i.test(q);
    const cohort=/habit|daytime.*night users|night users.*day/i.test(q);
    result={body,kind:guide?"Query help":simulation?"Simulation":forecast?"Forecast":"Observed",
      path:guide?null:simulation?"docs/scenario.js":forecast?"results/forecast.csv":cohort?"results/day_cohorts.csv":"docs/metrics.json",
      label:simulation?"Forecast model":forecast?"Forecast totals":cohort?"Cohorts":"Verified totals",
      tips:simulation?["What if demand grows 2%?","What if nothing changes?"]:["Which city has the lowest night margin?","Night orders by week"]};
  }
  $("starters").hidden=true;
  const turn=addText(messages,"div","","turn");
  addText(turn,"div",q,"bubble question");
  const head=addText(turn,"div","","answer-heading");
  addText(head,"span",result.kind,"badge");
  if(result.path){
    const a=addText(head,"a",result.label+" ↗");
    a.href="https://github.com/sdiganth102-tech/zippto-night-owl/blob/main/"+result.path;
    a.target="_blank";a.rel="noopener";
  }
  addText(turn,"div",result.body,"bubble");
  $("next").replaceChildren();
  for(const tip of result.tips||[])addText($("next"),"button",tip).onclick=()=>ask(tip);
  $("q").value="";
  messages.scrollTop=turn.offsetTop;
  if(innerWidth<741)$("chat").scrollIntoView({block:"start"});
}
function setupAssistant(){
  assistant=createAssistant(data,chatData,trends);
  $("owl-mark").append(document.querySelector(".brand svg").cloneNode(true));
  const nights=find("All","post","night","both");
  const panel=$("night-pulse");
  addText(panel,"strong",(nights[8]<0?"−":"")+"₹"+(Math.abs(nights[8])/1e5).toFixed(2)+" lakh");
  addText(panel,"div","Total contribution");
  addText(panel,"div","Weekly orders · W9 to W16","weekly-label");
  const chart=addText(panel,"div","","pulse-chart");
  const values=weeks.slice(8).map(w=>find("All",w,"night","both")[0]);
  chart.setAttribute("role","img");
  chart.setAttribute("aria-label","Weekly night orders, "+values.join(", "));
  values.forEach((v,i)=>{
    const bar=addText(chart,"i","");
    bar.style.height=v/Math.max(...values)*100+"%";
    bar.title="Week "+(i+9)+" · "+int(v)+" orders";
  });
  const row=addText(panel,"div","","pulse-row");
  addText(row,"span",int(nights[0])+" orders");
  addText(row,"span",money(nights[3])+" / order");
  const samples=[
    ["01","Current performance","Are night orders making money?","What's the current status?"],
    ["02","CSV quality","Did all six CSV files pass the checks?"],
    ["03","Completed experiment","What did we learn from free delivery?","What experiments have we run?"],
    ["04","Proposed tests","What should we test next?"],
    ["05","Six-month outlook","What if nothing changes?"],
    ["06","Cost simulation","What if shifts cost ₹2,000 and waivers fall 8%?"]
  ];
  for(const [number,title,question,prompt] of samples){
    const b=addText(document.querySelector("#chat .samples"),"button","");
    addText(b,"small",number+"   /   "+title);
    addText(b,"span",question);
    b.onclick=()=>ask(prompt||question);
  }
  const completed=chatData.studies.filter(s=>s.status==="Completed").length;
  for(const [title,count,q] of [
    ["CSV files",Object.keys(chatData.audit.files).length+" checked","CSV status"],
    ["Experiments",completed+" complete","What experiments have we run?"],
    ["Operating cases",Object.keys(chatData.cases).filter(k=>k.split("|").length===4).length+" modeled","Which simulations have we run?"]
  ]){
    const b=addText($("sources"),"button",title);
    addText(b,"span",count);b.onclick=()=>ask(q);
  }
  document.querySelector("#chat [data-quick]").onclick=e=>ask(e.currentTarget.dataset.quick);
  $("clear").onclick=()=>{
    context={};planner.clear();assistant.reset();$("messages").replaceChildren();
    $("next").replaceChildren();$("starters").hidden=false;$("q").value="";$("q").focus();
  };
  $("open-plan").onclick=()=>page("plan");
}
function start(payload){
  data=payload;cities=Object.keys(data.stores);
  $("city").innerHTML=opt("All","All cities")+cities.map(x=>opt(x,x)).join("");
  $("period").innerHTML=["post","pre","full",...weeks].map(x=>opt(x,labels[x])).join("");
  $("measure").innerHTML=metrics.map((x,i)=>opt(i,x)).join("");
  document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>page(b.dataset.page));
  document.querySelectorAll("select").forEach(s=>s.onchange=()=>{if(s.id==="city")stores();render()});
  $("download").onclick=()=>{
    const a=document.createElement("a");
    const url=URL.createObjectURL(new Blob([exportRows.map(r=>r.join(",")).join("\n")],{type:"text/csv"}));
    a.href=url;a.download="zippto-"+["city","store","band","period","arm"].map(x=>$(x).value).join("-")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $("reset").onclick=reset;
  $("ask").onsubmit=e=>{e.preventDefault();if($("q").value.trim())ask($("q").value.trim())};
  setupAssistant();
  details();planner=createForecast(data);reset();
  const target=document.body.dataset.start||location.hash.slice(1);
  page(target==="forecast"?"plan":target==="chat"?"chat":target==="experiment"?"test":"explore");$("loading").hidden=true;
}
if(window.zipptoData)start(window.zipptoData);
else fetch("metrics.json").then(r=>r.json()).then(start).catch(e=>{$("loading").textContent="Could not load the dashboard. Please refresh.";console.error(e)});

