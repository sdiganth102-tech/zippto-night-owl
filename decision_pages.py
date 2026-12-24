"""Opening decision pages, complete weekly waiver schedule and closing memo."""
import unit_economics_report as ui
from unit_economics_report import (L,R,txt,line,box,dot,section,table,callout,
                                   ink,teal,red,slate,grid,mint,pale)
from night_outlook import cell, RATES, FREE, GROWTH, first
from outlook_pages import lakh


def strip(y,items):
    box(L,y,R-L,74,ink)
    for i,(v,label,color) in enumerate(items):
        x=L+14+179*i
        if i:
            line(x-11,y+14,x-11,y+60,"#416575")
        txt(x,y+33,v,19,"B",color,limit=157)
        txt(x,y+55,label,9.6,"S","#E6F1F3",limit=159)


coral="#FFBAA6"
aqua="#AAE9D8"
white="#FFFFFF"


def free_pct(p,w):
    return 100*p.loc[w,"free"]/p.loc[w,"orders"]


def trend(p,y):
    """Horizontal axis in forecast weeks, vertical axis in lakh rupees."""
    series=[(-.015,red,"-1.5%"),(0,slate,"Flat"),(.01,teal,"+1%"),(.02,"#5149A3","+2%")]
    txt(L,y,"Weekly demand growth",10,"S",slate)
    for i,(g,color,name) in enumerate(series):
        x=L+149+i*94
        line(x,y-3,x+21,y-3,color,2.5)
        txt(x+27,y,name,10,"B",color)
    px=lambda w:L+40+w*18.8
    py=lambda amount:y+23-amount*4.65
    for amount in [0,-10,-20,-30]:
        line(px(0),py(amount),px(26),py(amount),ink if not amount else grid,.7)
        txt(L+28,py(amount)+3,str(amount),9.5,"S",slate,"right")
    for w in [0,4,8,13,17,21,26]:
        txt(px(w),y+184,"Start" if not w else f"W{w}",9,"S",slate,"center")
    for g,color,_ in series:
        values=[0]+(p["unchanged",g].total_cm.loc[:26]/1e5).tolist()
        for w in range(1,27):
            line(px(w-1),py(values[w-1]),px(w),py(values[w]),color,2.1)
        for w in (13,26):
            dot(px(w),py(values[w]),3.2,color)


def front(start,text,p,ops):
    c=ui.c
    start(1,"Current status   /   28 Sep to 22 Nov 2026","Night orders lost ₹6.32 lakh in eight weeks",
          "Zippto delivered 29,343 orders placed between midnight and 4 AM IST, or 16.89% of orders since launch. All four cities lost money on night delivery after store costs.")
    strip(166,[("3,538","Last week’s night orders",white),("-₹21.52","Per night order",coral),
               ("+14.85%","Order lift with free delivery",aqua)])
    section(272,"What changed after launch?","Two eight-week periods   /   all four cities")
    table(286,["Measure","Before launch","After launch","Change"],[211,116,113,104],[
        ["Day deliveries","143,255","144,383","+0.79%"],
        ["Night deliveries","0","29,343","+29,343"],
        ["Total deliveries","143,255","173,726","+21.27%"],
        ["All-hours contribution, ₹ lakh","139.64","133.99","-5.65"]],22,10.4,strong=(3,),negative=(3,))
    section(428,"Every night shift costs ₹2,300","16 stores   /   896 shifts in eight weeks")
    for i,(label,v,color) in enumerate([("Earned before stores",48.71,teal),("Cost of night shifts",70.23,red)]):
        y=448+i*28
        txt(L,y+12,label,10.4,"S",slate)
        box(L+145,y,300,16,pale)
        box(L+145,y,300*v/75,16,color)
        txt(R,y+12,f"₹{v:.2f} / order",10.6,"B",color,"right")
    text(522,"An average ₹475.08 basket earns ₹48.71 after discounts, the 22% revenue share, delivery fees, rider costs and packaging. Store costs add ₹70.23 per order. Gurugram and Hyderabad account for 83.8% of the night loss.",569)
    section(596,"Demand fell from launch week to the last week","Delivered night orders")
    for i in range(8):
        value=cell(period=i+9)[0]
        x=L+i*68
        box(x,610,65,51,mint if i in (0,7) else pale)
        txt(x+32,627,f"W{i+1}",9.3,"S",slate,"center")
        txt(x+32,650,f"{value:,}",12,"B",ink,"center")
    callout(688,"Volume fell 10.34% from week 1 to week 8",
            "Free delivery increased night orders per assigned user, but reduced contribution before store costs by ₹12.48 per user. The experiment tested the waiver. It cannot tell us how many night orders would have happened during the day without the launch.",102)
    c.showPage()

    start(2,"Simulation   /   No policy change","What if nothing changes?",
          "Hold 16 stores open at ₹2,300 per night and keep the current fee mix. The baseline repeats 3,538 orders per week at the eight-week average of ₹48.71 before store costs.")
    strip(165,[("-₹85,265","Each week at flat demand",coral),("-₹11.08 lakh","13 weeks to 21 Feb 2027",coral),
               ("-₹22.17 lakh","26 weeks to 23 May 2027",coral)])
    section(271,"Cumulative night contribution","₹ lakh since 23 Nov 2026   /   forecast only")
    trend(p,297)
    section(519,"How much could demand change the result?","Contribution in ₹ lakh")
    rows=[]
    for g in GROWTH:
        v=p["unchanged",g]
        w=first(v)
        rows.append([f"{100*g:+g}%" if g else "Flat",f"{v.orders.loc[:26].sum():,.0f}",
                     lakh(v.loc[13,"total_cm"]),lakh(v.loc[26,"total_cm"]),f"W{w}" if w else "None in 52w"])
    table(533,["Weekly growth","26w orders","13w result","26w result","First week ≥0"],
          [120,98,98,101,127],rows,21.5,10.2,strong=(1,),negative=(2,3))
    text(684,"The flat case delivers 45,994 orders over 13 weeks. Adding the historical loss to the next 26 weeks brings the cumulative deficit to ₹28.48 lakh. Growth scenarios compound from the first week.",712,10.2)
    callout(726,"At today’s fee mix, stores need 5,289 orders each week",
            "That is about 49.5% above the last observed week. Even 2% growth every week leaves a six-month loss of ₹7.79 lakh. The first positive week and recovery of earlier losses are separate milestones.",74)
    c.showPage()

    start(3,"Simulation   /   Fee waiver only","What if waivers fall 8% every week?",
          "Restore the ₹25 delivery fee on 8% of remaining waived demand every week, even if orders fall. Assume 87.1% of orders losing the waiver still arrive and pay the fee.")
    v=p["cut8",0]
    strip(166,[("88,102","Deliveries in 26 weeks",white),("-₹17.07 lakh","26-week contribution",coral),
               ("+₹5.10 lakh","Gain over unchanged",aqua)])
    section(272,"With an 8% cut, fewer deliveries are free","Free share of delivered night orders")
    for w in range(27):
        pct=100*FREE if not w else free_pct(v,w)
        x=L+5+w*20
        h=pct*1.43
        mark=w in (0,4,8,13,20,26)
        box(x,382-h,13,h,teal if mark else "#90CFC0")
        if mark:
            tx=max(L+16,min(R-16,x+6.5))
            txt(tx,376-h,f"{pct:.1f}%",9,"B",teal,"center")
            txt(tx,399,f"W{w}" if w else "Start",9,"S",slate,"center")
    section(433,"Every weekly cut from 6% to 15%","Flat demand   /   current costs   /   ₹ lakh")
    rows=[]
    for rate in RATES:
        v=p[f"cut{rate}",0]
        rows.append([f"{rate}%",*[f"{free_pct(v,w):.2f}%" for w in (4,13,26)],
                     f"{v.orders.loc[:26].sum():,.0f}",lakh(v.loc[13,"total_cm"]),lakh(v.loc[26,"total_cm"])])
    table(447,["Cut / wk","W4 free","W13 free","W26 free","26w orders","13w result","26w result"],
          [60,68,75,74,95,86,86],rows,21,10,strong=(2,),negative=(5,6))
    text(699,"The 8% policy gives up about 3,886 deliveries over six months. At 15%, another 1,130 deliveries disappear for an additional ₹1.48 lakh of contribution. All ten policies still lose money.",727,10.3)
    callout(740,"The key risk is how many customers accept the fee",
            "Fee restoration helps if over 59.8% of affected orders stay. The 87.1% estimate compares paid and free orders per assigned user. The trial never directly tested withdrawal.",65)
    c.showPage()

    start(4,"Simulation   /   Costs and demand","How much would lower costs help?",
          "Keep all 16 stores and cut remaining waivers by 8% weekly. Reducing the nightly cost from ₹2,300 to ₹2,000 saves ₹33,600 a week, provided service and volume hold.")
    section(174,"Six-month result at each demand growth rate","₹ lakh   /   8% weekly cut")
    rows=[]
    for cost,saving in [(2300,0),(2100,0),(2000,0),(1800,0),(1700,0),(2000,4)]:
        selected=ops.loc[(ops.cut_pct==8)&(ops.shift_inr==cost)&(ops.saving_per_order_inr==saving)]
        rows.append([f"₹{cost:,}"+(" + ₹4 saving" if saving else ""),*[lakh(x) for x in selected.cm_26w]])
    table(189,["Cost per shift","-1.5% / wk","Flat","+0.5% / wk","+1% / wk","+2% / wk"],
          [145,83,72,86,79,79],rows,21.5,10.2,strong=(2,5),negative=(1,2,3,4,5))
    text(362,"The last row also models rider cost falling from ₹58 to ₹55 and packaging from ₹7 to ₹6 per delivery. These are targets to test. No supplier savings or service improvements have been confirmed.",397,10.3)
    section(427,"Combine pricing with either operating change","26-week contribution in ₹ lakh")
    rows=[]
    for rate in RATES:
        selected=ops.loc[(ops.cut_pct==rate)&(ops.shift_inr==2000)&(ops.saving_per_order_inr==0)]
        rows.append([f"{rate}%",*[lakh(selected.loc[selected.growth_pct==g,"cm_26w"].item()) for g in (0,1)],
                     *[lakh(p[f"staged{rate}",g].loc[26,"total_cm"]) for g in (0,.01)]])
    table(442,["Cut / wk","₹2,000 flat","₹2,000 +1%","14 to 12 flat","14 to 12 +1%"],
          [74,109,116,117,128],rows,19.5,10,strong=(2,4),negative=(1,2,3,4))
    text(680,"The alternative opens 14 stores for four weeks, then 12. It saves 75% of the ₹2,300 cost per paused shift and moves 80% of affected orders at ₹5 extra each. It excludes the ₹2,000 shift target. Growth rates are weekly.",724,10.1)
    callout(737,"At flat demand and an 8% cut, break-even requires about ₹1,714 per shift",
            "This is a 25.5% reduction with all stores open and no other savings. At ₹2,000, even a 1% weekly rise in demand leaves a shortfall of ₹84,129 unless other costs fall.",67)
    c.showPage()


def schedule(start,text,p):
    start(5,"Simulation   /   Weekly schedule","How many deliveries would remain free?",
          "Each column applies the same relative cut in every week from 23 November 2026. Values show the percentage of delivered night orders with no fee. The starting share is 53.69%.")
    rows=[[f"W{w}",*[f"{free_pct(p[f'cut{r}',0],w):.2f}" for r in RATES]] for w in range(1,27)]
    table(166,["Cut",*[f"{r}%" for r in RATES]],[44]+[50]*10,rows,20.2,9.8,strong=(3,12,25))
    text(738,"For an 8% cut, multiply 53.69% by 0.92 each week to find the free share of potential orders. Divide by the share still delivered to get this table. The model treats 12.9% of orders losing the waiver as lost sales. Growth affects paid and free demand equally.",797,10.5)
    ui.c.showPage()


def memo(start,text,p,ops,study):
    model=study["basket"]
    flat,falling=model["cases"][:2]
    assert flat["days"]==falling["days"]==28 and flat["first_week"] is None and falling["first_week"] is None
    start(21,"Decision memo   /   Chief Financial Officer","Bigger baskets alone cannot fund nights yet",
          "Budget for continued losses. Test an 8% weekly reduction in remaining waivers and verify ₹2,000 night shifts separately. The observed basket trend gives no credible break-even date within a year.")
    section(176,"What happens over the next two quarters?","Night contribution in ₹ lakh")
    rows=[]
    def add(label,g,a,b):
        rows.append([label,f"{g:+g}%" if g else "Flat",lakh(a),lakh(b)])
    for key,label,g in [("unchanged","No change",0),("cut8","8% weekly cut only",0),
                        ("cut15","15% weekly cut only",0),("staged10","10% cut, 14 then 12 stores",0),
                        ("staged10","10% cut, 14 then 12 stores",1)]:
        v=p[key,g/100]
        add(label,g,v.loc[13,"total_cm"],v.loc[26,"total_cm"])
    for r,s,g in [(8,0,0),(8,0,1),(8,4,-1.5),(8,4,0),(8,4,1)]:
        a=ops.loc[(ops.shift_inr==2000)&(ops.cut_pct==r)&(ops.growth_pct==g)&
                  (ops.saving_per_order_inr==s)].iloc[0]
        add("8% cut, ₹2,000 shift"+(" and ₹4 saved per order" if s else ""),g,a.cm_13w,a.cm_26w)
    for i,r in enumerate((flat,falling),1):
        rows.insert(i,["AOV grows 0.345% every four weeks","Flat" if i==1 else f"{r['weekly_order_rate']:.2%}",
                       lakh(r["13"]["total_cm"]),lakh(r["26"]["total_cm"])])
    table(190,["Policy or assumption","Orders / wk¹","13 weeks","26 weeks"],[268,95,90,91],rows,
          18.4,9.8,strong=(0,1,7,11),negative=(2,3))
    text(447,"¹ Weekly order growth before policy changes. From 23 Nov 2026 to 21 Feb or 23 May 2027. Totals exclude the ₹6.32 lakh launch loss and overhead. Other rows hold AOV flat. Assume 87.1% stay at ₹25, 75% savings on paused shifts and 80% transfers at ₹5 extra.",490,10)
    section(510,"Why relying on basket growth is risky")
    for i,(heading,body) in enumerate([
            ("The increase is too small to establish a trend.",
             "Night AOV rose from ₹474.28 to ₹475.92 across four-week halves while orders fell 5.20%. The 95% interval for the change spans -₹3.61 to +₹6.88. Among 5,865 returning buyers, average spend fell ₹0.23."),
            ("At 3,538 orders a week, the average basket must reach ₹584.62.",
             f"Compounding from ₹{model['base']:.2f} with fees and costs fixed gives ₹{flat['52']['aov']:.2f} by week 52 and a ₹{-flat['52']['total_cm']/1e5:.2f} lakh annual loss. Weekly costs would be covered only in week {flat['mechanical_week']} if growth persisted. Eight weeks cannot support that forecast."),
            ("Test changes that directly affect contribution.",
             "Charging ₹25 earned ₹12.48 more per assigned user before store costs in the randomized trial. The final row covers weekly costs in week 10 and recovers launch losses in week 31, conditional on growth and savings.")]):
        y=540+i*61
        txt(L,y,f"0{i+1}",10.4,"B",teal)
        txt(L+30,y,heading,11.2,"B",ink)
        assert ui.para(y+16,body,10.1,13,slate,L+30,R-L-30)<=y+44
    callout(723,"Review in week 4 before expanding",
            "Retain a randomized comparison group. Check whether at least 60% of affected orders stay, verify shift savings and compare all-hours contribution. Pause if contribution falls, on-time delivery worsens or refunds rise. Eight weeks cannot support reliable odds of profit.",81)
    ui.c.showPage()
