"""Scenario pages for the Zippto decision report."""
from night_outlook import first, project, threshold, OPTIONS
import unit_economics_report as ui
from unit_economics_report import (L, R, section, table, callout, line, txt, dot,
                                  teal, slate, ink, red, grid)


def lakh(value):
    return f"{value/100000:+.2f}"


def wk(p, col):
    i = first(p, col)
    return f"W{i}" if i else "—"


def chart(paths):
    section(430,"Weekly night contribution","₹ thousands   /   staged plan")
    series = [(-.015,red,"−1.5%"),(0,slate,"Flat"),(.01,teal,"+1%"),(.02,"#5149A3","+2%")]
    txt(L,457,"Underlying weekly demand growth",9.8,"S",slate)
    for i,(_,color,label) in enumerate(series):
        x=L+183+91*i
        line(x,454,x+17,454,color,2.3)
        txt(x+23,457,label,10,"B",color)
    px=lambda w:L+40+(w-1)*(R-L-52)/25
    py=lambda v:580-v*.85
    for v in range(-80,121,40):
        line(px(1),py(v),px(26),py(v),ink if v==0 else grid,1 if v==0 else .5)
        txt(L+30,py(v)+3,str(v),9.3,"S",slate,"right")
    for w in [1,5,9,13,17,21,26]:
        txt(px(w),668,f"W{w}",9.3,"S",slate,"center")
    for g,color,_ in series:
        values=paths["staged10",g].weekly_cm/1000
        for w in range(2,27):
            line(px(w-1),py(values[w-1]),px(w),py(values[w]),color,2)
        for w in [5,26]:
            dot(px(w),py(values[w]),3,color)
    dot(px(12),py(paths["staged10",.01].loc[12,"weekly_cm"]/1000),3.8,teal)


def draw(start,text,paths,replay):
    c=ui.c
    flat=paths["unchanged",0]
    start(10,"Night outlook   /   Pricing","What happens when the ₹25 fee returns?",
          "Night service handled 29,343 orders, or 16.89% of all deliveries since launch. We cannot tell how many would have happened during the day. The fee test helps estimate how many orders might stay.")
    section(177,"How many orders might stay?")
    text(200,"The paid group placed 0.6501 orders per assigned user against 0.7467 with free delivery. Dividing the first by the second gives 87.1%. Assume 87 of every 100 orders losing a waiver still arrive as paid orders. The trial compared groups and never observed how buyers react to losing a benefit.",247)
    text(264,"The model holds the basket and fulfillment mix at the eight-week average. Before store costs, a waived order contributes ₹37.13 and a paid one ₹62.13. Keeping more than 59.8% of affected orders improves contribution because ₹37.13 divided by ₹62.13 is 59.8%.",309)
    section(335,"Fee options with all 16 stores open","Flat demand   /   contribution in ₹ lakh")
    rows=[]
    for key,label in [("unchanged","Keep waivers"),("cut10_every4","Cut 10% every 4 weeks"),
                      ("cut8","Cut 8% weekly"),("cut10","Cut 10% weekly"),("end_waivers","End all in week 1")]:
        p=paths[key,0]
        rows.append([label,f"{p.orders.loc[:4].sum():,.0f}",lakh(p.loc[4,"total_cm"]),
                     f"{p.orders.loc[:26].sum():,.0f}",lakh(p.loc[26,"total_cm"]),
                     lakh(p.loc[26,"total_cm"]-flat.loc[26,"total_cm"]) if key!="unchanged" else "—"])
    table(350,["Waiver policy","4w orders","4w result","26w orders","26w result","26w gain"],[152,77,73,86,80,76],
          rows,24,10.1,strong=(3,),negative=(2,4))
    text(518,"A weekly cut starts in week 1 and applies to the remaining free share of potential orders. At 10%, the share falls from 53.69% to 35.23% after four cuts. Of orders still delivered, 36.1% are free. The slower plan first changes the fee in week 4.",566)
    section(594,"Why phase it out if ending it saves more?")
    text(618,"The weekly 10% cut gives up about 4,319 deliveries over 26 weeks to earn ₹5.67 lakh more than leaving fees unchanged. If just half of affected orders stay, the loss instead reaches ₹24.19 lakh. A gradual test lets Zippto measure that risk before withdrawing every waiver.",670)
    callout(698,"Fees alone cannot close the gap at current demand",
            "Even if all 3,538 weekly orders stayed and every buyer paid ₹25, the network would lose about ₹37,777 a week. This is night contribution after the costs in the supplied sheet. Corporate overhead and future customer value are excluded.",94)
    c.showPage()

    start(11,"Night outlook   /   Store operations","Can fewer stores cover the same area?",
          "Test shorter night rosters before reducing coverage. For a second option, move orders to nearby stores only where capacity and travel times allow. Keep daytime service intact.")
    section(174,"A two-step trial in Gurugram and Hyderabad")
    text(197,"In weeks 1–4, test pausing the midnight shifts at SGUR00 and SHYD02, which served 1,269 and 1,240 night orders in eight weeks. From week 5, add SGUR02 and SHYD00 only if the trial passes. These four stores handled 17.3% of network night orders.",246)
    text(262,"After applying the fee change, assume open sites keep 80% of affected orders at ₹5 extra per transfer. Charge ₹575 of each ₹2,300 paused shift for costs that remain. Four fewer shifts a night then save ₹48,300 a week before lost orders and routing costs.",311)
    section(338,"Ways to reduce night costs","10% weekly waiver cut   /   flat demand")
    rows=[]
    for key,label in [("cut10","16 stores, current cost"),("cut10_cost10","16 stores, 10% cheaper shifts"),
                      ("cut10_cost20","16 stores, 20% cheaper shifts"),("cut10_14","14 stores throughout"),
                      ("cut10_12","12 stores throughout"),("staged10","14 then 12, save 75% per pause"),
                      ("staged_full_saving","14 then 12, save 100% per pause")]:
        p=paths[key,0]
        rows.append([label,f"{p.orders.loc[:26].sum():,.0f}",lakh(p.loc[26,"total_cm"]),
                     f"{p.loc[26,'weekly_cm']:+,.0f}"])
    table(353,["Night coverage","26w orders","26w ₹ lakh","Week 26 ₹"],[239,95,98,112],
          rows,22,10,strong=(5,),negative=(2,3))
    text(550,"Under the staged plan, ₹11.59 lakh of shift savings over 26 weeks covers ₹1.62 lakh of contribution lost on 2,790 orders and ₹0.56 lakh to reroute 11,160 orders. That saves ₹9.41 lakh beyond the fee change. All reduced networks assume 75% savings unless specified.",604)
    text(620,"With every store open, the 26-week result would reach zero at about ₹1,733 per shift, a 24.6% reduction. This requires the same service and volume. Check staffing, utility and vendor agreements to see what can actually be removed.",670)
    callout(699,"Capacity is the biggest operational risk",
            "The two remaining stores in each affected city would average about 80% more orders per site than the four-store average at the same local demand. The data give no routes or spare capacity. Check address coverage, peak rider loads and delivery promises first.",95)
    c.showPage()

    start(12,"Night outlook   /   26 weeks","How losses could change over six months",
          "This alternative cuts waivers 10% weekly and moves from 14 to 12 stores in week 5. Growth compounds on 3,538 orders from week 1 before fee and coverage losses.")
    section(176,"Contribution by period","₹ lakh   /   each row covers only that period")
    rows=[]
    cases=[flat]+[paths["staged10",g] for g in [-.015,0,.01,.02]]
    a=1
    for b,date in [(4,"20 Dec 2026"),(8,"17 Jan 2027"),(13,"21 Feb"),(17,"21 Mar"),(21,"18 Apr"),(26,"23 May")]:
        rows.append([f"{date}   ({b-a+1}w)",*[lakh(p.weekly_cm.loc[a:b].sum()) for p in cases]])
        a=b+1
    rows.append(["All 26 weeks",*[lakh(p.loc[26,"total_cm"]) for p in cases]])
    table(190,["Period ending","No change¹","−1.5% / wk","Flat","+1% / wk","+2% / wk"],
          [131,91,89,64,84,85],rows,22,10,strong=(6,),negative=(1,2,3,4,5))
    text(385,"¹ Current fees and 16 stores at flat demand. Other columns show the staged plan. Periods follow a 4–4–5 week calendar from 23 November. Totals use unrounded contributions.",410,9.8)
    chart(paths)
    callout(695,"At flat demand, the staged plan saves ₹15.08 lakh over 26 weeks",
            "Deliveries fall from 91,988 to 84,879. The first 13 weeks lose ₹4.72 lakh versus ₹11.08 lakh unchanged. By May, the staged plan loses ₹7.09 lakh in total. Adding the ₹6.32 lakh already lost brings the full shortfall to ₹13.41 lakh.",99)
    c.showPage()

    start(13,"Night outlook   /   Break-even","When would nights pay for themselves?",
          "A positive week covers that week’s costs. The next milestone is repaying losses since the forecast began. Full recovery also covers the ₹6.32 lakh lost during the launch.")
    section(175,"Break-even milestones for the staged plan","13 and 26 weeks in ₹ lakh")
    rows=[]
    for g,label in [(-.015,"−1.5%"),(0,"Flat"),(.005,"+0.5%"),(.01,"+1%"),(.02,"+2%"),(.01,"+1% for 8w, then flat")]:
        p=paths["staged_fade" if "then" in label else "staged10",g]
        rows.append([label,lakh(p.loc[13,"total_cm"]),lakh(p.loc[26,"total_cm"]),
                     wk(p,"weekly_cm"),wk(p,"total_cm"),wk(p,"including_history")])
    table(190,["Weekly growth","13w","26w","First week ≥0","Forecast ≥0","Full recovery"],
          [141,57,57,99,92,98],rows,23,10,strong=(3,),negative=(1,2))
    text(373,"W1 begins 23 November 2026. A dash means no crossing within 52 weeks. For later dates the model continues the same growth and operating assumptions through 21 November 2027.",399,10)
    section(426,"At 1% growth, the plan barely pays for six months")
    for i,(w,date,desc) in enumerate([("W12","8 Feb 2027","The first positive week earns ₹703 after store costs."),
                                      ("W26","17 May 2027","The 26 weeks earn ₹14,268. The full deficit is still ₹6.17 lakh."),
                                      ("W37","2 Aug 2027","The launch loss is recovered if demand keeps growing.")]):
        y=454+i*26
        dot(L+4,y-3,3,teal)
        txt(L+17,y,w,10.5,"B",teal)
        txt(L+61,y,date,10.3,"B",ink)
        txt(L+150,y,desc,10.3,"R",slate,limit=R-L-150)
    section(546,"Required weekly demand growth","To reach each milestone by week 26")
    rows=[]
    for key,label in [("cut10","Fee change only"),("staged10","Fee change and fewer shifts")]:
        rates=[]
        for col in ["weekly_cm","total_cm","including_history"]:
            rate=threshold(lambda g:project(**OPTIONS[key],growth=g,count=26).loc[26,col],growth=True)
            rates.append(f"{rate:.3%}")
        rows.append([label,*rates])
    table(561,["Policy","Cover week 26","Cover 26 weeks","Full recovery"],[192,111,126,115],
          rows,23,10.3,strong=(1,))
    text(654,"At flat demand, week 26 delivers about 3,194 orders against 3,461 needed to cover shifts. Sustained 1% weekly growth would raise underlying demand by 29.5% and produce 4,137 deliveries that week.",691,10.4)
    callout(711,"A short surge changes the decision",
            "If growth lasts only eight weeks at 1% and then stops, the plan loses ₹3.61 lakh over 26 weeks. The first positive week slips to week 27. The business still has a cumulative deficit after a year.",83)
    c.showPage()

    start(14,"Night outlook   /   Uncertainty","How likely is a profit?",
          "The trial provides strong evidence that charging the fee improves contribution per assigned user before shift costs. Eight weeks of operations cannot establish reliable odds of future profitability.")
    section(175,"Would past weeks cover the new costs?","Week 26 policy applied to each observed week")
    rows=[]
    for key,label in [("unchanged","Current fees and shifts"),("cut10","Waiver reduction only"),
                      ("cut10_14","Fewer waivers and 14 stores"),("staged10","12 stores, 75% shift savings"),
                      ("staged_full_saving","12 stores, 100% shift savings")]:
        s=replay.loc[replay.policy==key,"week26_policy_cm"]
        rows.append([label,f"{(s>=0).sum()} of 8",f"{s.min():+,.0f}",f"{s.max():+,.0f}"])
    table(189,["Policy","Weeks ≥0","Lowest ₹","Highest ₹"],[232,92,110,110],rows,21.5,10.1,
          strong=(3,),negative=(2,3))
    text(340,"Each replay uses one week’s actual volume, fee mix, store shares and average basket economics. All alternatives use the 10% weekly waiver cut. The staged plan clears zero only at launch-week demand and mix. These eight replays are stress tests. One success in eight is not a 12.5% forecast.",386,10.3)
    section(416,"How much of a paused shift can Zippto save?","26-week contribution in ₹ lakh")
    rows=[]
    for key,label in [("staged_half_saving","50%   /   ₹1,150"),("staged10","75%   /   ₹1,725"),
                      ("staged_full_saving","100%   /   ₹2,300")]:
        rows.append([label,*[lakh(paths[key,g].loc[26,"total_cm"]) for g in [0,.005,.01,.02]]])
    table(431,["Saving per shift","Flat demand","+0.5% / wk","+1% / wk","+2% / wk"],
          [153,106,100,90,95],rows,22,10.1,strong=(1,),negative=(1,2,3,4))
    text(542,"At 1% weekly growth, the six-month surplus disappears below 86.45% paid retention, 78.34% transfer to open stores or 74.08% savings per paused shift. Each threshold holds the other inputs fixed. Even small declines across several measures can erase the gain.",593,10.4)
    section(618,"What to verify before week 5")

    text(642,"Keep a randomized group on free delivery. Compare orders and contribution per assigned user across all hours. Stop the fee rollout if contribution falls. Separately compare similar service areas with and without paused shifts, keeping the fee mix balanced.",696)
    callout(711,"Require proof of savings and service quality",
            "Verify at least ₹1,725 saved per paused shift and 80% of affected orders retained locally. Compare with the 80.31% on-time and 2.72% refund baselines. Restore coverage if service deteriorates. Refit the forecast weekly and pause expansion while losses persist.",88)
    c.showPage()

    start(15,"Night outlook   /   Operating decision","Which combination should Zippto test?",
          "Start with a measured fee rollout and test the shift savings separately. At flat demand, even an immediate end to waivers leaves a loss if a quarter of paused shift costs remain.")
    section(177,"Fee and store decisions together","Contribution over 26 weeks in ₹ lakh")
    rows=[]
    for key,label,stores,savings in [
            ("unchanged","Current fees","16","—"),
            ("staged_no_cut","Current fees","14 then 12","75%"),
            ("staged8","Cut waivers 8% weekly","14 then 12","75%"),
            ("staged10","Cut waivers 10% weekly","14 then 12","75%"),
            ("staged_end","End waivers now","14 then 12","75%"),
            ("staged_end_full_saving","End waivers now","14 then 12","100%"),
            ("immediate_full_saving","End waivers now","12 from start","100%")]:
        rows.append([label,stores,savings,*[lakh(paths[key,g].loc[26,"total_cm"]) for g in [0,.01]]])
    table(192,["Pricing","Night stores","Shift saving","Flat demand","+1% / wk"],
          [172,100,87,96,89],rows,22.5,10,strong=(3,),negative=(3,4))
    text(395,"Every reduced network assumes 80% of affected orders can transfer for ₹5 extra each. The two-stage plan starts with 14 sites for four weeks. It limits the number of customers exposed while Zippto checks delivery times and the actual cost of each change.",446)
    section(472,"What would a flat-demand surplus require?")
    text(495,"The last row assumes immediate changes and no remaining costs at four paused sites. At 3,178 weekly deliveries, contribution after routing is ₹1,95,201 against ₹1,93,200 of shifts. The surplus is only ₹2,001 a week. Just ₹72 of unavoidable cost per paused store per night wipes it out.",549)
    section(573,"What if fewer customers accept the fee?")
    text(597,"Invert the trial’s 95% interval for the free-to-paid order ratio to get a plausible range for the paid-to-free ratio, 83.5% to 90.8%. Using those endpoints as switching assumptions at 1% growth moves the highlighted plan from a ₹69,930 loss to a ₹1,02,113 surplus.",653)
    text(659,"This range tests sensitivity to the fee estimate. It leaves out uncertainty in growth, service quality and store savings. Customers losing an existing benefit may behave differently from the trial groups.",696,10.2)
    callout(711,"Budget for the loss until actual demand justifies a different plan",
            "Allow ₹7.09 lakh for 26 weeks if demand holds and the pilot works. A 1.5% weekly decline, close to the launch-to-last-week trend, raises that loss to ₹15.90 lakh. If the pilot fails, reassess the weakest areas before committing to another quarter.",87)
    c.showPage()
