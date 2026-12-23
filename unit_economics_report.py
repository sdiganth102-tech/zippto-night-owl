"""Generate the Zippto v1.1 period review. Requires pandas, reportlab and Segoe UI."""
import math
import sys
from pathlib import Path

from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

from unit_economics import calculate, ROOT


data, columns, idle = calculate(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "runs/check1")


def total(phase=None, band=None, city=None, week=None):
    part = data
    for name, key in (("phase", phase), ("hour_band", band), ("city", city), ("week", week)):
        if key is not None:
            part = part[part[name] == key]
    return part[columns].sum()


pre, post = total("before"), total("after")
day, night = total("after", "day"), total("after", "night")
assert pre.n == 143255 and post.n == 173726 and night.n == 29343 and idle == 0
assert math.isclose(day.cm - pre.cm + night.cm, post.cm - pre.cm, abs_tol=1e-6)
cities = ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]
weeks = [total(week=i) for i in range(1, 17)]
nights = [total(band="night", week=i) for i in range(9, 17)]
assert all(t.cm < 0 for t in nights)

OUT = ROOT / "output/pdf/Zippto_Unit_Economics_16_Weeks.pdf"
OUT.parent.mkdir(exist_ok=True, parents=True)
for key, filename in [("R", "segoeui"), ("B", "segoeuib"), ("S", "seguisb")]:
    fm.registerFont(TTFont(key, "C:/Windows/Fonts/" + filename + ".ttf"))
W, H = 620, 862
L, R = 38, W-38
ink, teal, red, slate = "#102A3C", "#00756C", "#B63B24", "#476174"
grid, mint, pale, peach = "#CCD9DC", "#E4F4EF", "#F0F4F6", "#FCEDE6"
white = "#FFFFFF"
c = Canvas(str(OUT), pagesize=(W, H), pageCompression=1)
c.setTitle("Zippto Night Owl | Unit economics before and after launch")
c.setAuthor("Zippto Night Owl analysis")
c.setSubject("Weeks 1-8 versus weeks 9-16, 3 August to 22 November 2026")


def box(x,y,w,h,color):
    c.setFillColor(HexColor(color))
    c.rect(x,H-y-h,w,h,fill=1,stroke=0)


def line(x,y,x2,y2,color=grid,weight=.6):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(weight)
    c.line(x,H-y,x2,H-y2)


def dot(x,y,r,color):
    c.setFillColor(HexColor(color))
    c.circle(x,H-y,r,fill=1,stroke=0)


def txt(x,y,text,size=10.5,font="R",color=ink,align="left",limit=None):
    width = fm.stringWidth(text,font,size)
    if limit and width > limit + .1:
        raise ValueError(f"Text too wide by {width-limit:.1f}pt: {text}")
    left = x - width * {"left":0, "right":1, "center":.5}[align]
    assert L-2 <= left and left+width <= R+2, (text, left, width)
    c.setFillColor(HexColor(color))
    c.setFont(font,size)
    c.drawString(left,H-y,text)


def para(y, text, size=11, leading=16, color=slate, x=L, width=R-L, font="R"):
    chunk = ""
    for word in text.split():
        new = (chunk+" "+word).strip()
        if fm.stringWidth(new,font,size) > width:
            txt(x,y,chunk,size,font,color)
            y += leading
            chunk = word
        else:
            chunk = new
    txt(x,y,chunk,size,font,color)
    return y


def start(num, section, title, subtitle):
    box(L,25,19,5,teal)
    txt(L,49,"ZIPPTO   /   NIGHT OWL",10,"B",teal)
    txt(R,49,f"UNIT ECONOMICS     /     {section.upper()}     /     {num:02d}",9,"B",slate,"right")
    line(L,62,R,62)
    txt(L,100,title,25.6,"B")
    assert para(124,subtitle,11.4,16.5) < 144
    line(L,819,R,819)
    txt(L,839,"Zippto Night Owl v1.1    /    Delivered orders    /    3 Aug - 22 Nov 2026    /    IST",9,"R",slate)
    txt(R,839,f"{num}   /   4",9,"B",teal,"right")


def section(y,title,unit=""):
    txt(L,y,title,14,"B")
    if unit:
        txt(R,y,unit,9.5,"S",slate,"right",R-L-fm.stringWidth(title,"B",14)-8)


def table(y, headers, widths, rows, height=22, size=10.3, strong=(), subtotals=(), negative=()):
    assert sum(widths) == R-L
    for i, row in enumerate([headers]+rows, -1):
        assert len(row)==len(widths)
        header = i == -1
        fill = ink if header else mint if i in strong else pale if i in subtotals else white
        box(L,y,R-L,height,fill)
        x = L
        for j, (value, w) in enumerate(zip(row,widths)):
            font = "B" if i in strong else "S" if header or i in subtotals or j==0 else "R"
            color = white if header else teal if i in strong else ink
            if not header and j in negative and value.startswith("-"):
                color = red
                font = "S"
            fs = size-.6 if header else size
            txt(x+7 if j==0 else x+w-7,y+height/2+fs*.35,value,fs,font,color,
                "left" if j==0 else "right",w-12)
            x += w
        y+=height
        if not header:
            line(L,y,R,y,grid,.4)
    return y


def callout(y,title,copy,height=75):
    box(L,y,R-L,height,mint)
    box(L,y,3,height,teal)
    txt(L+14,y+21,title,11.5,"B",teal)
    assert para(y+39,copy,10.3,14,ink,L+14,R-L-26) <= y+height-7


def unit(s,key="cm"):
    return s[key]/s.n


def rupees(v):
    return ("-" if v<0 else "") + f"₹{abs(v):,.2f}"


def delta(v,digits=2):
    return f"{v:+,.{digits}f}" if abs(v)>.00001 else f"{0:.{digits}f}"


def growth(a,b):
    return f"{(b/a-1)*100:+.1f}%" if a else "New cost"


start(1,"Period comparison","Orders rose 21.3%. Contribution fell 4.0%.",
      f"Daytime orders earned ₹{(day.cm-pre.cm)/100000:.2f} lakh more in the second period. Night delivery lost "
      f"₹{-night.cm/100000:.2f} lakh, leaving Zippto with ₹{(pre.cm-post.cm)/100000:.2f} lakh less total contribution over eight weeks.")
section(178,"Eight-week operating statement","₹ lakh unless specified   /   1 lakh = ₹100,000")
txt(L,200,"Weeks 1-8     3 Aug - 27 Sep 2026",10.3,"S",slate)
txt(R,200,"Weeks 9-16     28 Sep - 22 Nov 2026",10.3,"S",teal,"right")
rows = [["Delivered orders",f"{pre.n:,.0f}",f"{post.n:,.0f}",delta(post.n-pre.n,0),growth(pre.n,post.n)]]
for name, key in [("Gross merchandise value","gmv"),("Refunds","refund_amount"),("Net GMV","net_gmv"),
                  ("Discounts","discount"),("Goods margin","goods"),("Delivery fees","delivery_fee"),
                  ("Net revenue","revenue"),("Rider costs","rider"),("Packaging","pack"),
                  ("Before night store costs","variable"),("Night store costs","fixed"),
                  ("Total contribution","cm"),("Contribution / order (₹)","unit")]:
    a,b = [unit(t) if key=="unit" else t[key]/100000 for t in (pre,post)]
    rows.append([name,f"{a:,.2f}",f"{b:,.2f}",delta(b-a),growth(a,b)])
table(213,["Measure","Weeks 1-8","Weeks 9-16","Difference","Change"],
      [181,94,97,88,84],rows,20.4,10.2,strong=(12,13),subtotals=(3,7,10),negative=(3,4))
para(537,"Cost rows show positive expenses. Net GMV deducts refunds. The supplied revenue formula uses gross GMV less discounts, as detailed on page 4. Differences use unrounded values.",9.5,13)
section(584,"Weekly contribution per order","₹ per delivery   /   all service hours")
px = lambda i: L+39 + i*31.9
py = lambda v: 724-(v-70)*3.55
split = (px(7)+px(8))/2
box(split,602,R-split,123,"#F0F8F6")
for val in (70,80,90,100):
    yy=py(val)
    line(L+27,yy,R,yy)
    txt(L+20,yy+3,str(val),9,"R",slate,"right")
for i,t in enumerate(weeks):
    clr=ink if i<8 else teal
    if i>0 and i!=8:
        line(px(i-1),py(unit(weeks[i-1])),px(i),py(unit(t)),clr,1.8)
    dot(px(i),py(unit(t)),3.2,clr)
    txt(px(i),741,str(i+1),9,"S",slate,"center")
line(split,602,split,726,teal,.9)
txt(split+9,636,"Night delivery launched",9.5,"B",teal)
txt(L+40,646,f"First eight weeks    {rupees(unit(pre))}",10,"B",ink)
txt(split+9,669,f"Second eight weeks    {rupees(unit(post))}",10,"B",teal)
txt(L,741,"Wk",9,"S",slate)
para(770,"Both periods cover 56 days and the same four cities. This comparison describes the change in recorded contribution. It cannot isolate what customers would have done without night delivery.",10.4,15)
c.showPage()

start(2,"Per-order economics",f"Why a night order lost ₹{-unit(night):.2f}",
      f"After rider and packaging costs, a night order contributed {rupees(unit(night,'variable'))}. Keeping stores open cost "
      f"{rupees(unit(night,'fixed'))} per night order. The gap remained in every week after launch.")
section(177,"Contribution per delivered order","₹ per order except counts and percentages")
groups = [pre,day,night,post]
rows = [["Delivered orders"]+[f"{s.n:,.0f}" for s in groups]]
for label, key in [("Average order value","gmv"),("Less discounts","discount"),("Discounted basket","basket"),
                   ("Goods margin at 22%","goods"),("Plus delivery fee","delivery_fee"),("Net revenue","revenue"),
                   ("Less rider cost","rider"),("Less packaging","pack"),("Before night store costs","variable"),
                   ("Less night store cost","fixed"),("Contribution per order","cm"),("Contribution / GMV","ratio")]:
    row=[label]
    for s in groups:
        if key=="basket":
            row.append(f"{unit(s,'gmv')-unit(s,'discount'):.2f}")
        elif key=="ratio":
            row.append(f"{s.cm/s.gmv:.2%}")
        else:
            row.append(f"{unit(s,key):.2f}")
    rows.append(row)
table(190,["Measure","W1-8 day","W9-16 day","W9-16 night","W9-16 all"],[179,83,91,101,90],
      rows,21.6,10.5,strong=(11,12),subtotals=(3,6,9),negative=(3,))
para(510,"Weeks 1-8 had daytime orders only. Night covers 00:00 to before 04:00 IST. The final column divides each combined total by all 173,726 deliveries. Values are rounded independently.",9.7,14)
section(563,"Night contribution per order by week","₹ per night delivery")
line(L,590,R,590,slate,.9)
txt(L,584,"₹0",9,"S",slate)
for i,s in enumerate(nights):
    mid=L+34+i*68
    h=-unit(s)*3.05
    box(mid-21,590,42,h,"#D86B4B" if i not in (3,4,6) else "#B63B24")
    txt(mid,590+h+14,f"{unit(s):.2f}",10.3,"B",red,"center")
    txt(mid,699,f"W{i+9}",9.6,"B",slate,"center")
    txt(mid,714,f"{s.n:,.0f}",9.5,"R",slate,"center")
txt(L,730,"Order counts appear below each week.",9,"R",slate)
callout(743,"Daytime contribution held steady",
        f"Daytime contribution moved from {rupees(unit(pre))} to {rupees(unit(day))} per order. Night deliveries made up "
        f"{night.n/post.n:.1%} of post-launch volume and brought the combined average down to {rupees(unit(post))}.",64)
c.showPage()

city_nights = {name: total("after","night",name) for name in cities}
loss_share = (city_nights["Gurugram"].cm + city_nights["Hyderabad"].cm)/night.cm
assert all(t.cm < 0 for t in city_nights.values())
start(3,"City comparison","Night demand fell short in all four cities",
      f"Hyderabad and Gurugram accounted for {loss_share:.1%} of the night loss. Bengaluru came closest to covering costs, "
      f"losing ₹{-unit(city_nights['Bengaluru']):.2f} per night order.")
section(177,"Contribution per order by city","₹ per order")
rows=[]
for name in cities+[None]:
    parts = [total("before",city=name),total("after","day",name),
             total("after","night",name),total("after",city=name)]
    rows.append([name or "All cities"] + [f"{unit(t):.2f}" for t in parts] +
                [delta(unit(parts[3])-unit(parts[0]))])
table(191,["City","W1-8 all","W9-16 day","W9-16 night","W9-16 all","Change (₹)"],
      [108,74,91,99,88,84],rows,23,10.4,strong=(4,),negative=(3,5))
para(346,"The last column compares each city’s combined per-order contribution in weeks 9-16 with weeks 1-8.",9.5,13)
section(384,"Night orders per open store per night","Weeks 9-16")
dot(L+4,405,3.6,teal)
txt(L+14,408,"Observed average",9.5,"S",teal)
dot(L+143,405,3.6,ink)
txt(L+153,408,"Break-even average",9.5,"S",ink)
txt(R,408,"Total night loss",9.5,"S",red,"right")
sx = lambda v: L+100+(v-15)*8.6
for v in [15,25,35,45,55]:
    line(sx(v),429,sx(v),617,grid,.55)
    txt(sx(v),635,str(v),9,"R",slate,"center")
for i,(name,t) in enumerate(city_nights.items()):
    y = 450+i*48
    observed, needed = t.n/t.store_nights, t.fixed/t.store_nights/unit(t,"variable")
    txt(L,y+4,name,10.4,"S")
    line(sx(observed),y,sx(needed),y,"#9DACB4",2.3)
    for v,color,side in ((observed,teal,-1),(needed,ink,1)):
        dot(sx(v),y,4.6,color)
        txt(sx(v)+side*9,y+3.4,f"{v:.1f}",10.1,"B",color,"right" if side<0 else "left")
    txt(R,y+4,f"₹{-t.cm:,.0f}",10.6,"B",red,"right")
para(661,"Each city operated four stores for 56 nights. Break-even orders per store per night equal ₹2,300 divided by that city’s average contribution per night order before store costs.",10.4,15)
required=night.fixed/unit(night,"variable")
callout(709,f"Network break-even would require {required/night.n-1:.1%} more night orders",
        f"At the observed sales mix, the network needed about {math.ceil(required):,} orders over eight weeks. "
        f"It received {night.n:,.0f}. That works out to {required/night.store_nights:.1f} orders per store per night "
        f"to break even versus {night.n/night.store_nights:.1f} observed. This assumes unchanged unit economics and no extra stores.",90)
c.showPage()

start(4,"Calculation detail","How each city earned its margin",
      "Each row shows one city and service period. Amounts are rupees per delivered order. The order count gives the weight used in the network averages.")
section(176,"Per-order calculation","₹ per delivery   /   order count shown separately")
for i,(label,phase,band) in enumerate([
    ("Weeks 1-8   /   Day only", "before","day"),
    ("Weeks 9-16   /   Day", "after","day"),
    ("Weeks 9-16   /   Night", "after","night")]):
    y=200+i*134
    txt(L,y,label,10.7,"B",teal)
    rows=[]
    for name in cities:
        t=total(phase,band,name)
        rows.append([name,f"{t.n:,.0f}"]+[f"{unit(t,k):.2f}" for k in (
            "gmv","discount","delivery_fee","revenue","rider","pack","fixed","cm")])
    table(y+9,["City","Orders","GMV","Disc.","Fee","Revenue","Rider","Pack","Store","CM"],
          [80,55,54,45,42,61,45,41,59,62],rows,20.1,9.4,negative=(9,))
section(607,"Accounting rules")
for y, title, copy in [
    (632,"Revenue","Net revenue = 22% of (GMV less discounts) plus the delivery fee collected. "
     "The fee reflects actual waivers. GMV measures the basket before discounts and refunds."),
    (671,"Costs","Contribution margin (CM) deducts riders, packaging and night store costs from net revenue. "
     "Riders cost ₹58 from 00:00 to 04:00, ₹34 from 06:00 to 22:00 and ₹42 otherwise."),
    (710,"Store nights","Each of 16 stores costs ₹2,300 per night for 56 nights. The calendar includes all 896 store-nights, "
     "even if empty. All 896 had deliveries. Daytime has no night store charge."),
    (749,"Refunds",f"The cost sheet uses gross GMV for revenue. If refunds also reduced the goods margin by 22% of refunded GMV, "
     f"night contribution would fall to {rupees(unit(night,'sensitivity'))} per order.")]:
    txt(L,y,title,10,"B",teal)
    assert para(y,copy,9.7,13,ink,L+83,R-L-83) <= y+14
para(787,"Sources include cleaned orders, the store roster, cost_rider_by_hour.csv and cost_sheet.json. Contribution covers the listed costs only. Corporate overhead and any future customer value are outside this calculation.",9.2,12)
c.showPage()
c.save()
print(OUT)
