/* Forecast arithmetic and query decoding. All units are per week unless labelled. */
const Scenario = (() => {
  const horizons=[4,8,12,13,26,52];
  const start=Date.UTC(2026,10,23);
  function label(t,end=false){
    return new Date(start+((t-1)*7+(end?6:0))*86400000)
      .toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  }
  function baseline(data,city="All"){
    const get=(time,group="both")=>data.cube[[city,time,"night",group].join("|")];
    const [n,gmv,prior,,,,,variable,fixed]=get("post");
    const history=Array.from({length:8},(_,i)=>get(9+i)[0]);
    const share=get("post","free_delivery")[0]/n;
    const aov=gmv/n, fee=25, rider=58, pack=7, margin=22, rent=2300;
    // Invert the published cost-sheet identity. Reconciled against discounts in the cleaned CSV.
    const discount=aov-(variable/n+rider+pack-fee*(1-share))/(margin/100);
    const retention=100*data.effects.orders_user.control/data.effects.orders_user.free;
    const sites=["SGUR00","SHYD02","SGUR02","SHYD00"];
    const exposed=k=>sites.slice(0,k).reduce((v,id)=>v+data.cube[id+"|post|night|both"][0],0)/n;
    return {city,history,volume:history[7],prior,share,aov,fee,rider,pack,discount,margin,rent,
      stores:fixed/(56*rent),growth:0,cut:8,mode:"relative",cadence:1,retention,horizon:26,
      aovGrowth:0,staged:false,exposure:city==="All"?[exposed(2),exposed(4)]:[0,0]};
  }
  function project(s){
    if(s.staged&&(s.city!=="All"||s.stores!==16))throw Error("The staged pilot starts with all 16 stores.");
    const retention=s.mode==="lost"?0:s.retention/100;
    let balance=s.prior, month=0, monthOrders=0, first=null,recovery=null;
    const weeks=[];
    for(let t=1;t<=52;t++){
      const aov=s.aov*(1+s.aovGrowth/100)**t;
      const paused=s.staged?(t<=4?2:4):0;
      const exposed=s.staged?s.exposure[t<=4?0:1]:0;
      const fixed=7*s.rent*(s.stores-.75*paused);
      const base=(aov-s.discount)*s.margin/100-s.rider-s.pack;
      const periods=Math.floor(t/s.cadence);
      const remaining=s.mode==="points"?Math.max(0,s.share-periods*s.cut/100):
        s.share*(1-s.cut/100)**periods;
      const displaced=s.share-remaining;
      const paidShare=(1-s.share)+displaced*retention;
      const kept=1-.2*exposed;
      const delivered=(remaining+paidShare)*kept;
      const average=base+s.fee*paidShare/(remaining+paidShare)-5*.8*exposed/kept;
      const target=average>0?Math.ceil(fixed/average-1e-8):null;
      const factor=(1+s.growth/100)**t;
      const potential=s.volume*factor;
      const free=remaining*potential*kept, paid=paidShare*potential*kept;
      const orders=free+paid, lost=potential-orders;
      const cm=orders*average-fixed;
      balance+=cm;
      if(t<=4){month+=cm;monthOrders+=orders}
      if(first===null && cm>=0)first=t;
      if(recovery===null && balance>=0)recovery=t;
      weeks.push({t,orders,free,paid,lost,freeRate:100*free/orders,average,target,cm,balance,
        aov,fixed,stores:s.stores-paused,total:balance-s.prior,
        low:Math.min(...s.history)*factor*delivered,high:Math.max(...s.history)*factor*delivered});
    }
    const w4=weeks[3];
    const breakevenGrowth=w4.average>0?100*((1+s.growth/100)*(w4.fixed/(w4.orders*w4.average))**.25-1):null;
    return {weeks,first,recovery,month,monthOrders,fixed:w4.fixed,retention,breakevenGrowth,
      fullyPaid:s.volume*((s.aov-s.discount)*s.margin/100-s.rider-s.pack+s.fee)-7*s.rent*s.stores,week4:w4};
  }
  function normalize(q){
    return q.toLowerCase().replace(/\bbangalore\b/g,"bengaluru").replace(/\bgurgaon\b/g,"gurugram")
      .replace(/\bbombay\b/g,"mumbai").replace(/\bper\s*cent(?:age)?\s+points?\b/g,"pp")
      .replace(/\bper\s*cent\b/g,"%").replace(/[−–]/g,"-").replace(/(\d)\s*%/g,"$1%")
      .replace(/\beight\b/g,"8").replace(/\bten\b/g,"10").replace(/\bfour\b/g,"4");
  }
  function isScenario(raw){
    return /what if|reduc|\bcuts?\b|decreas|phase out|phase-out|waiv.*\d|when .*profit|when .*break|when .*recover|%.*growth|growth.*%|forecast.*%|free deliver.*%|%.*free deliver|all (?:the )?(?:possib|scenari|options|cases|outcomes|combinations)|compare all/.test(normalize(raw));
  }
  // Return a validated patch. Unknown queries never change assumptions.
  function parse(raw,places){
    const q=normalize(raw).replace(/(\d),(\d{3})/g,"$1$2").replace(/rs\.?\s*(?=\d)/g,"₹"), patch={},cuts=[];
    const error=msg=>({error:msg});
    if(/reset|start over/.test(q))return {reset:true};
    const all=/all (?:the )?(?:possib|scenari|options|cases|outcomes|combinations)|sensitivity|every scenario|compare all/.test(q);
    if(/daily|every day|per day|yearly|annually|every other week|fortnight/.test(q))return error("Choose weekly cuts or one cut every four weeks.");
    if(/increase (?:the )?free|more free delivery|raise (?:the )?waiver/.test(q))return error("I can model reductions in free delivery. Use a cut of 0% to keep the current offer.");
    const cities=places.filter(p=>q.includes(p.toLowerCase()));
    if(cities.length>1)return error("Choose one city at a time, or ask for all cities.");
    if(cities.length)patch.city=cities[0];
    if(/all cities|network|nationwide/.test(q))patch.city="All";
    if(/(?:monthly|every month|per month|once a month|every 4 weeks|each month)/.test(q))patch.cadence=4;
    else if(/weekly cuts?|weekly reduc|every (?:single )?week|each week|per week|every 7 days|% weekly\b(?! (?:demand |order )?growth)/.test(q))patch.cadence=1;
    if(/percentage point|\bpp\b|\dpp/.test(q))patch.mode="points";
    if(/lost orders|lose all|none (?:stay|pay)|no one pays|all (?:are )?lost|orders (?:disappear|are lost)/.test(q))patch.mode="lost";
    if(/relative|compoun|remaining/.test(q))patch.mode="relative";
    if(/experiment proxy|default retention/.test(q))patch.retention=null;
    const horizon=q.match(/(?:over|for|next|show)\s+(\d+)\s*weeks?/);
    if(horizon){
      if(!horizons.includes(+horizon[1]))return error("Choose 4, 8, 12, 13, 26 or 52 weeks.");
      patch.horizon=+horizon[1];
    }
    if(/\b(six|6) months?\b/.test(q))patch.horizon=26;
    if(/\bquarter\b/.test(q))patch.horizon=13;
    if(/\b(one |a |1 )?year\b/.test(q))patch.horizon=52;
    let rest=q;
    function take(re,key,sign=1){
      const m=rest.match(re);
      if(m){patch[key]=sign*Number(m[1]);rest=rest.replace(m[0]," ")}
    }
    take(/(?:aov|basket(?: value)?|average order value)\s+(?:growth|grows?|rises?|increases?|up)\s*(?:of |at |by )?([+-]?\d+(?:\.\d+)?)%/,"aovGrowth");
    take(/([+-]?\d+(?:\.\d+)?)%\s*(?:weekly )?(?:aov|basket(?: value)?|average order value) growth/,"aovGrowth");
    if(/flat (?:basket|aov)/.test(q))patch.aovGrowth=0;
    if(Math.abs(patch.aovGrowth)>3)return error("Choose a weekly AOV change between −3% and 3%.");
    if(/(?:shift|rider|packaging|store cost|basket|aov|fee)\w* (?:cost )?(?:by |down by |up by )?₹?\d+%/.test(rest))
      return error("Use rupee amounts for costs and prices, or say ‘AOV grows 1%’.");
    if(/(?:reduce|lower|cut|decrease).*?(?:costs?|shift|fee|packaging|rider).*?by ₹/.test(rest))return error("Enter the new amount, for example ‘set shifts to ₹2,000’.");
    for(const [key,unit,min,max] of [
      ["rent","(?:night )?(?:store[- ]?)?shifts?|store(?: cost| rent| per night)?|rent",0,5000],
      ["fee","(?:delivery )?fee",0,60],["aov","aov|basket(?: value)?|average order value",150,950],
      ["rider","rider(?: cost)?",20,100],["pack","packaging|packing",0,30],["discount","discount",0,100]
    ]){
      const amount="₹?\\s*(\\d+(?:\\.\\d+)?)(?![\\d.%])";
      const prefix=new RegExp("\\b(?:"+unit+")\\b(?: (?:costs?|are|at|is|to|of|be|drops?|falls?|reduce|lower|goes|per night)){0,4}\\s*"+amount);
      const suffix=new RegExp(amount+"\\s*(?:per |a |for |for each )?(?:"+unit+")\\b");
      const match=rest.match(prefix)||rest.match(suffix);
      if(match){
        if(+match[1]<min||+match[1]>max)return error("Choose a "+key+" amount between ₹"+min+" and ₹"+max+".");
        patch[key]=+match[1];rest=rest.replace(match[0]," ");
      }
    }
    if(/(?:save |saving |plus |and )?₹4 (?:saving |saved )?per (?:order|delivery)/.test(rest)){
      patch.rider=55;patch.pack=6;rest=rest.replace(/₹4 (?:saving |saved )?per (?:order|delivery)/," ");
    }
    if(/14 (?:then|to|→) 12|staged (?:stores|coverage|pilot)|fewer stores/.test(q)){
      if(cities.length)return error("The staged pilot covers all four cities.");
      Object.assign(patch,{city:"All",staged:true,stores:16});
    }else{
      const count=q.match(/\b(\d+) (?:active |night )?stores?\b/);
      if(count){
        if(+count[1]<1||+count[1]>32)return error("Choose 1 to 32 active stores.");
        patch.stores=+count[1];patch.staged=false;
      }
    }
    take(/(?:demand|volume|(?:total )?orders)\s+(?:fall|drop|declin|decreas|shrink)\w*\s*(?:by )?(\d+(?:\.\d+)?)%/,"growth",-1);
    take(/(?:growth(?: rate)?|grows?|growing|increase in demand|(?:orders|demand|volume) (?:up|rises?|increases?))\s*(?:of |at |by |to |is )?([+-]?\d+(?:\.\d+)?)%/,"growth");
    take(/([+-]?\d+(?:\.\d+)?)%\s*(?:weekly )?(?:order |demand |volume )?growth/,"growth");
    take(/(?:retain|retention|keep)\s*(?:of |at |is )?(\d+(?:\.\d+)?)%/,"retention");
    take(/(\d+(?:\.\d+)?)%\s*(?:of (?:people|orders|customers) )?(?:stay|retention|pay|retained|remain|keep)/,"retention");
    if(/flat demand|no growth|unchanged demand/.test(q))patch.growth=0;
    if(/everyone pays|all (?:orders|customers) (?:stay|pay)|no (?:lost orders|drop.off)/.test(q)){patch.retention=100;patch.mode="relative"}
    if(/everyone pays|all (?:orders|customers) pay/.test(q)){cuts.push(100);patch.cadence=1}
    if(/(?:stop|end|remove|eliminate|no more) (?:all )?(?:free delivery|waivers)/.test(q))cuts.push(100);
    if(/no cut|no change|unchanged waiver|keep free delivery/.test(q))cuts.push(0);
    if(/(?:rider|packaging|margin|discount|fee|aov|basket|store cost)\D{0,12}\d+(?:\.\d+)?%/.test(rest)&&!/waiv|free delivery/.test(rest))
      return error("Use the unit cost controls for price, margin or cost changes. Percentages in chat refer to waiver cuts, retention or demand growth.");
    if(/₹|rupees|rs\.?\s*\d/.test(rest))return error("Name the cost and its new value. Try ‘₹2,000 shifts, ₹55 rider and ₹6 packaging’.");
    const pair=rest.match(/(\d+(?:\.\d+)?)\s*(?:or|and|vs\.?|versus)\s*\d+(?:\.\d+)?(?:%| *pp)/);
    if(pair)cuts.push(+pair[1]);
    for(const m of rest.matchAll(/([+-]?\d+(?:\.\d+)?)\s*(?:%|pp\b)/g))cuts.push(+m[1]);
    if(cuts.length>3||cuts.some(v=>v<0||v>100)||patch.retention<0||patch.retention>100)
      return error("Try up to three cuts, each between 0% and 100%. Retention also ranges from 0% to 100%.");
    if(patch.growth < -10||patch.growth>10)return error("Weekly growth must be between −10% and +10%.");
    if(cuts.length)patch.cut=cuts[0];
    if(!all&&!Object.keys(patch).length&&!/profit|even|payback|recover|month|forecast|how much|loss|earn|will we|scenario|when/.test(q))
      return error("Try “Compare 8% and 10% weekly cuts”, “What if demand grows 2%?” or “When does Mumbai break even?”");
    return {patch,cuts:[...new Set(cuts)],all};
  }
  function compare(s,proxy,rates=[8,10]){
    const grid=[];
    for(const cadence of [1,4])for(const mode of ["relative","points"]){
      for(const cut of rates)for(const retention of [0,50,proxy,100]){
        const patch={cut,cadence,mode,retention};
        const {first,recovery,month,week4,monthOrders}=project({...s,...patch});
        grid.push({patch,first,recovery,month,week4,monthOrders});
      }
    }
    return grid;
  }
  return {baseline,project,parse,normalize,isScenario,label,horizons,compare};
})();
if(typeof module!=="undefined")module.exports=Scenario;
