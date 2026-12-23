"""Build the CFO memo and the compact v1.1 report, with the M2 report as an appendix."""
import json
import io
import pandas as pd
from pypdf import PdfReader, PdfWriter
import unit_economics_report as ui
import night_outlook
import outlook_pages
from unit_economics_report import ROOT, L, R, W, H, Canvas, txt, line, box, dot, para, section, table, callout, ink, teal, red, slate, mint, grid, pale

output=ROOT/"output/pdf"
source=ROOT/"results"
effects=pd.read_csv(source/"effects.csv", index_col=0)
weekly=pd.read_csv(source/"weekly.csv", index_col=0)
d=json.loads((source/"diagnostics.json").read_text())
assert round(effects.loc["lift_pct","diff"],2)==14.85 and d["forecast_total"]==14152
base="https://github.com/sdiganth102-tech/zippto-night-owl"
dashboard="https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html"
buffer=io.BytesIO()
ui.c=c=Canvas(buffer,pagesize=(W,H))
def start(num,label,title,sub):
    box(L,25,20,5,teal)
    txt(L,49,"ZIPPTO   /   NIGHT OWL",10,"B",teal)
    txt(R,49,label.upper(),9.5,"B",slate,"right")
    line(L,62,R,62)
    txt(L,99,title,24.5,"B")
    assert para(124,sub,11.4,16.3) <= 157
    line(L,819,R,819)
    outlook=6<=num<=11
    txt(L,839,"From 23 Nov 2026   /   IST" if outlook else "3 Aug - 22 Nov 2026   /   IST",9,"S",slate)
    links=[(215,"Dashboard",dashboard),(303,"Answers & SQL",base+"/blob/main/answers.md"),(410,"Source files",base)]
    if outlook:
        links=[(215,"Fee simulator",dashboard+"#forecast"),(303,"All scenarios",base+"/blob/main/results/outlook_cases.csv"),(410,"Model",base+"/blob/main/night_outlook.py")]
    for x,t,url in links:
        txt(x,839,t,9,"B",teal)
        c.linkURL(url,(x,H-843,x+80,H-827),relative=0,thickness=0)
    txt(R,839,f"{num:02d}   /   12" if num>1 else "CFO MEMO",9,"B",teal,"right")

def text(y,body,limit,size=10.7):
    end=para(y,body,size,15.6)
    if end>limit:raise ValueError((body,end,limit))

def pv(x):
    return "<0.001" if x<.001 else f"{x:.3f}"
def row(label,r,n):
    return [label,*[f"{r[k]:.{n}f}" for k in ["control","free","diff"]],
            f"{r.low:.{n}f} to {r.high:.{n}f}",pv(r.p)]

start(1,"Memo to the CFO   /   Decision on night service","Phase out waivers and test fewer shifts",
      "Hold expansion. Restore the ₹25 fee on 10% of remaining waived demand each week. Test two fewer night shifts in Gurugram and Hyderabad combined before considering four.")
box(L,170,R-L,79,ink)
for i,(value,label) in enumerate([("-₹6.32 lakh","Night contribution"),("-₹21.52","Per night delivery"),("+14.85%","Orders per user with waiver")]):
    x=54+i*178
    if i:line(x-13,186,x-13,233,"#416575")
    txt(x,206,value,21,"B","#AAE9D8" if i==2 else "#FFBAA6")
    txt(x,228,label,9.8,"S","#E6F1F3")
section(283,"Three findings behind the decision")
for i,(title,desc) in enumerate([
    ("The stores did not cover their night shifts.",
     "Across 29,343 night deliveries, each order earned ₹48.71 after riding and packaging costs. The store shifts cost ₹70.23 per delivery. Gurugram and Hyderabad accounted for 83.8% of the shortfall. Bengaluru lost only ₹1.77 per order."),
    ("The fee waiver bought frequency at a loss.",
     "Across 42,000 assigned users, the waiver raised night orders per user by 14.85%. Night contribution before shared costs fell ₹12.48 per assigned user over eight weeks. The 95% interval puts the loss between ₹10.80 and ₹14.16."),
    ("At flat demand, the proposed changes still leave a loss.",
     "At 3,538 potential orders a week, the next 26 weeks lose ₹22.17 lakh unchanged, ₹16.50 lakh with fee changes alone or ₹7.09 lakh with fewer shifts too. The combined plan assumes 87% of affected orders switch to paid, 80% transfer to open stores and 75% of shift costs disappear.")]):
    y=315+i*95
    txt(L,y,f"0{i+1}",11,"B",teal)
    txt(L+34,y,title,12,"B")
    assert para(y+19,desc,10.7,15.2,slate,L+34,R-L-34)<=y+70
section(604,"What could change the decision")
text(627,"At 1% weekly growth, the combined plan covers weekly costs in week 12 and earns just ₹14,268 over 26 weeks. Night volume actually fell 10.34% from the first to last week. Slower service, continuing wages or a brief demand surge could erase the gain. Only the waiver was randomized.",681)
callout(701,"Next test and decision rule",
        "Keep a randomized fee holdout. Check payroll savings and spare capacity before moving orders. After four weeks, proceed only if all-hours contribution improves against comparable areas and delivery quality holds. Pages 6–11 of the report show the financial tests.",94)
c.showPage()

start(2,"Data quality   /   Business answers","From raw events to 316,981 deliveries",
      "Both checks used the original ZIP. The second process rebuilt expected rows independently, verified every cleaned field and reconciled all six CSV files.")
table(162,["Cleaning step","Affected","Remaining"],[328,103,113],[
    ["Original order events","", "340,249"],["Remove duplicate event IDs","3,702","336,547"],
    ["Exclude test events","900","335,647"],["Exclude cancelled orders","8,661","326,986"],
    ["Attach refunds to deliveries","10,005","316,981"]],20.5,10,strong=(4,))
text(307,"The cleaner mapped 13 city spellings to four cities using stores, correcting 102,359 rows. Converting 102,224 UTC times to IST changed 17,710 day/night labels. Only 1,133 duplicates were exact. The other 2,569 matched after normalization.",350,10.3)
text(364,"Refund IDs end in -R. Match the base ID, customer and store, then deduct the refund once from the original basket for net GMV. Raw flags overlap, so 917 test rows, 8,793 cancellations and 10,128 refund entries decline after earlier steps.",407,10.3)
section(437,"Twelve business answers","See the linked answer table for executable SQL")
table(449,["#   Metric","Verified result"],[211,333],[
    ["01   Delivered, all 16 weeks","316,981"],
    ["02   Net GMV rank, ₹ lakh","Bengaluru 321.24, Mumbai 291.64, Gurugram 170.17, Hyderabad 168.16"],
    ["03   Share at night","16.8904%"],
    ["04   Average order value","Night ₹475.08   /   Day ₹575.30"],
    ["05   Within promise","Night 80.31%   /   Day 66.58%"],
    ["06   Contribution per order","Night -₹21.52   /   Day ₹97.17"],
    ["07   Lowest night margin per order","Hyderabad, -₹52.14"],
    ["08   Night buyers with 2+ orders","7,687 of 8,968 (85.72%)"],
    ["09   Refunds as share of GMV","Night 2.72%   /   Day 1.81%"],
    ["10   Duplicate rows removed","3,702"],
    ["11   UTC timestamps, raw","102,224"],
    ["12   Night orders per assigned user","Free 0.746706   /   Control 0.650129   /   Lift 14.855%"]
    ],22,9.3,strong=(5,11))
text(761,"Q2-Q9 and Q12 cover 28 September through 22 November. Night starts at midnight and ends before 04:00 IST. The unit economics appendix provides the cost calculations for both eight-week periods.",803,10)
c.showPage()

start(3,"Experiment   /   Eight weeks","The waiver increased orders but cost money",
      "The free group placed 15,754 night orders and paid no delivery fee. The control group placed 13,589 and paid ₹25 on every night order. Both groups paid ₹15 by day.")
section(175,"Randomization checks","42,000 unique assignments   /   28 Sep 2026")
text(197,"The split was 21,098 free and 20,902 control. A 50:50 allocation check gave p = 0.339 and the city mix test gave p = 0.492. Pre-launch orders per user were 3.408 and 3.414. There was no missing or duplicate assignment.",239)
text(255,"The free group was 1.05 percentage points more likely to have ordered before launch (p = 0.002) and averaged 2.95 fewer days of tenure (p = 0.009). All absolute standardized differences were under 0.031. Adjustment for baseline differences left the conclusions intact.",300)
section(333,"Free delivery versus control","Free less control   /   two-sided tests")
keys=[("Night conversion (%)","conversion_pp",2),("Orders per user","orders_user",4),("Orders per buyer","orders_buyer",3),
      ("AOV (₹)","aov",2),("Pre-store ₹ per user","variable_user",2),("Pre-store ₹ per order","variable_order",2),
      ("Allocated ₹ per order","allocated_order",2),("Day orders per user","day_orders",3),
      ("All hours pre-store ₹ / user","all_hours_variable_user",2)]
table(346,["Measure","Control","Free","Change","95% interval","p"],[155,64,64,69,131,61],
      [row(k,effects.loc[j],n) for k,j,n in keys],23.2,9.8,strong=(1,4),negative=(3,))
text(599,"Conversion means at least one night delivery, with 4,542 free and 4,426 control buyers. Its change is in percentage points. Neither conversion nor AOV showed a clear change. The relative frequency lift was 14.85% (95% interval 10.09% to 19.83%).",647)
section(677,"Which margin matters for the waiver?")
text(701,"For a fee change with the same scheduled shifts, use contribution per assigned user before shared store costs. The ₹12.48 loss includes both foregone fees and extra orders. Allocated margin spreads each ₹2,300 shift across actual orders and is useful for operating accounts.",749)
text(769,"The allocation depends on other users’ orders. Its interval treats those rates as fixed. Use the full calendar cost when deciding whether to keep stores open.",803,10.2)
c.showPage()

start(4,"Experiment   /   Persistence","The weekly order advantage shrank by 66%",
      "Each point compares the same assigned groups, including users with zero orders that week. The difference approached zero by week 16.")
section(176,"Extra night orders per 1,000 assigned users","Free less control   /   95% interval")
px=lambda i:L+58+63*i
py=lambda v:386-4.46*v
for val in [-10,0,10,20,30,40]:
    line(L+29,py(val),R,py(val),slate if val==0 else grid,1 if val==0 else .5)
    txt(L+20,py(val)+3,str(val),9.4,"S",slate,"right")
for i,(_,r) in enumerate(weekly.iterrows()):
    x=px(i)
    for val in [r.low,r.high]:
        line(x-4,py(val*1000),x+4,py(val*1000),teal,1)
    line(x,py(r.low*1000),x,py(r.high*1000),teal,1.5)
    dot(x,py(r["diff"]*1000),4.3,teal)
    txt(x,451,f"W{i+9}",10,"B",slate,"center")
table(471,["Weekly contrast","Control","Free","Change","95% interval","p"],[142,71,69,70,131,61],
      [row(k,effects.loc[j],4) for k,j in [("Weeks 9-12","first_four"),("Weeks 13-16","last_four"),("Late less early","decay")]],
      23,9.7,strong=(2,))
text(585,"Table values are orders per assigned user per week. For each user, subtract the first four weeks’ average from the last four weeks’ average, then compare these changes across arms. The drop is consistent with novelty wearing off. It does not establish the cause.",634)
section(662,"Statistical method")
text(685,"The randomized unit is the customer. We compare all assignees with two-sided large-sample tests and 95% intervals. For ratios we use user-level delta-method errors and a log scale for relative lift. Buyer-only comparisons can reflect selection. Weekly intervals are pointwise.",735,10.4)
text(753,"A regression with treatment interactions, city, pre-launch activity, order count, GMV and tenure gave +0.0969 orders and -₹12.49 before store costs per user with robust errors. Treat secondary tests as exploratory. Shared store capacity may create spillovers.",803,10.4)
c.showPage()

start(5,"Customer behavior   /   Forecast","Night buyers placed about as many day orders",
      "After launch, the difference was 0.002 daytime orders per customer over eight weeks. The 95% interval ran from -0.069 to +0.073. There is little evidence of a daytime advantage.")
section(174,"Day orders per customer","Equal eight-week windows   /   all assignees")
table(188,["Cohort","Users","Before","After","Change"],[190,79,86,87,102],[
    ["At least one night order","8,968","3.454","3.439","-0.015"],
    ["No night orders","33,032","3.399","3.437","+0.038"],
    ["Difference","","0.055","0.002","-0.053"]],24,10.3,strong=(2,))
text(307,"The difference in changes was -0.053 orders per user (95% interval -0.114 to +0.008, p = 0.089). Buying at night is a choice, so this is descriptive. Assignment to free delivery increased daytime orders by an estimated 0.033 per user (95% interval -0.026 to +0.091, p = 0.275).",356)
text(380,"Daytime volume rose 0.79% across the two periods, from 143,255 to 144,383. Night orders fell 10.34% from launch week to week 16. Neither series establishes what would have happened without a launch.",421)
section(449,"Four-week night demand forecast","Unchanged locations, coverage and fees")
table(465,["Week","Dates, 2026","Baseline orders","At observed high"],[82,166,145,151],
    [[str(17+i),s,"3,538","3,946"] for i,s in enumerate(["23-29 Nov","30 Nov - 6 Dec","7-13 Dec","14-20 Dec"])]
    +[["Total","28 nights","14,152","15,784"]],21.5,10.3,strong=(4,))
text(619,"The last observed week was also the observed minimum. Repeating it gave the lowest average absolute error in four rolling one-week tests on weeks 13-16. Errors in orders were 55 for last week, 57.25 for the three-week mean, 73.32 for exponential smoothing and 89.13 for the four-week mean.",679,10.3)
callout(707,"The network needs roughly 5,289 orders per week to cover shifts",
        "Even a repeat of the strongest observed week would leave a gap. The high scenario is not a prediction bound. With only eight weeks and four backtests, demand could fall below the baseline or rise above the high. Reforecast after any fee or coverage change.",94)
c.showPage()

outlook_pages.draw(start,text,*night_outlook.build())
start(12,"AI judgment   /   Verification","How we checked the AI-assisted work",
      "AI drafted the cleaning rules, SQL, analysis code, dashboard and report. The team can reproduce the figures from the original ZIP and inspect every calculation in the linked repository.")
section(187,"One concrete mistake")
text(212,"An early AI-generated calculation used the Boolean launch flag as a row selector when assigning store costs to grouped totals. Pandas interpreted it as a mask of the wrong length and stopped with an indexing error. A period summary made this way could not be used.",265)
text(285,"The corrected calculation builds a calendar with every enabled store and every post-launch date. It then joins orders to the calendar. Sixteen stores times 56 nights gives 896 cost entries at ₹2,300 each, or ₹20,60,800, even if a store receives no orders.",337)
section(367,"Independent checks")
for i,(heading,body) in enumerate([
    ("Data quality","A separate checker read raw CSV rows using Python dates and decimal amounts. It compared every output field. Eight deliberate changes to synthetic outputs all triggered failures."),
    ("Economics","A second calculation in SQLite started from the original ZIP and matched counts, GMV, discounts, fees and contribution for all 96 week, city and service-band combinations."),
    ("Experiment","The assignment roster retained zero-order users. All 15,754 treated night orders had zero fees and every control night order had a ₹25 fee. Regression adjustment tested baseline imbalance."),
    ("Scenarios","The fee projections match the dashboard. Replaying all eight weeks unchanged reproduces observed contribution. The model deducts each lost order once and charges for idle shifts.")]):
    y=397+i*68
    txt(L,y,heading,10.8,"B",teal)
    assert para(y,body,10.4,14.6,ink,L+94,R-L-94)<y+48
section(690,"Reproduction and scope")
text(715,"The repository contains the 12 answers with their SQL, a cleaning audit, experiment tables, the four-week forecast and the dashboard code. The following four-page appendix presents the cost build-up by period, city and hour band.",765)
text(781,"All monetary amounts are INR. The analysis uses the supplied Zippto Night Owl v1.1 dataset and cost sheet. The experiment tests the fee waiver only.",805,9.7)
c.showPage()
c.save()
reader=PdfReader(buffer)
assert len(reader.pages)==12
for memo in [True,False]:
    writer=PdfWriter()
    writer.append(reader,pages=(0,1 if memo else 12))
    if not memo:
        writer.append(str(ui.OUT),outline_item="Appendix | Unit economics")
        for i,name in enumerate(["CFO memo","Cleaning and 12 answers","Experiment","Novelty","Day orders and forecast","Restoring fees","Night stores","Six-month outlook","Break-even dates","Sensitivity and pilot","Policy comparison","AI judgment"]):
            writer.add_outline_item(name,i)
    writer.add_metadata({"/Title":"Zippto Night Owl | "+("CFO memo" if memo else "Analysis and decision"),"/Author":"Zippto Night Owl project"})
    file=output/("CFO_Memo.pdf" if memo else "Zippto_Night_Owl.pdf")
    writer.write(str(file))
    print(file)

