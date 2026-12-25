# Zippto Night Owl

**Night delivery lost ₹6.32 lakh in eight weeks.** Each night order contributed ₹48.71 after rider and packaging costs. Keeping stores open cost ₹70.23 per order, leaving a shortfall of ₹21.52.

[Live Streamlit dashboard](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html) · [Fast browser version](https://sdiganth102-tech.github.io/zippto-night-owl/) · [Five-page brief](output/pdf/Night_Owl_Brief.pdf) · [Full report](output/pdf/Zippto_Night_Owl.pdf) · [CFO memo](output/pdf/CFO_Memo.pdf) · [12 answers and queries](answers.md)

## [Explore the fee-waiver scenarios](https://sdiganth102-tech.github.io/zippto-night-owl/#forecast)

Select **Run scenarios** in Forecast. The six plans load the original all-city assumptions for unchanged service, weekly waiver reductions, continued AOV growth, cheaper shifts, a staged store pilot or combined savings. Type “Run all plans” for a comparison of 13, 26 and 52 weeks. “Try ₹2,000 shifts and 1% demand growth” updates the active scenario. “Show weekly returns” opens the customer frequency study. These are local simulations and queries. They never initiate customer trials.

The staged plan uses the four stores identified in the report. It charges 25% of paused shift costs and moves 80% of affected orders at ₹5 each. The combined plan cuts remaining waivers by 8% per week, assumes ₹2,000 shifts, a ₹55 rider cost and ₹6 packaging, and grows demand by 1% per week. The observed basket scenario holds orders flat and uses the compounded rate between equal four-week halves.

Ask “Compare 8% and 10% weekly cuts” and then “What if demand grows 2%?” in the Forecast tab. Select **Compare all** to see 32 combinations of two cuts, two intervals, two interpretations and four retention assumptions. Select a result to chart it. The simulation runs locally and supports CSV downloads. [Streamlit forecast](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html#forecast)

| Weekly reduction in remaining free share | Four-week contribution at flat demand | First weekly break-even with 2% weekly demand growth | Cumulative recovery at 2% |
|---|---:|---:|---:|
| No cut | -₹3,41,061 | Week 21 | Week 43 |
| 8% | -₹3,17,264 | Week 15 | Week 33 |
| 10% | -₹3,11,902 | Week 14 | Week 32 |

The forecast starts on 23 November 2026. The four-week result covers 28 days ending 20 December. No default network scenario breaks even within 52 weeks at flat demand. The original four-week no-change forecast and backtest remain available below the simulator.

**Inputs.** Week 16 volume is 3,538 orders. Basket value, discount and the 53.69% starting free share use the full eight weeks of night service. The initial proxy for the share of displaced orders that convert to paid delivery is 87.1%, the ratio of control to free orders per assigned user. This is a sensitivity assumption. The experiment never directly measured switching. Set retention to zero to model lost orders or 100% to model a full shift into paid orders. The model holds existing paid orders constant apart from underlying growth.

**Timing.** Growth compounds on potential demand from the first projected week. A relative cut multiplies the remaining eligible share by one minus the cut. A percentage-point cut subtracts a fixed share down to zero. Cuts apply in weeks 1, 2, 3, ... or in weeks 4, 8, 12, ... . The realized free share divides free orders by remaining deliveries. These are scenarios, not causal estimates. A fee or coverage change may itself affect customer behavior and capacity.

**Break-even.** Weekly contribution equals fulfilled orders times goods margin after discounts and variable fulfillment costs, plus paid orders times the fee, less seven nights of store costs. Weekly break-even is the first nonnegative week. Cumulative recovery includes the historical night shortfall and every projected week. The chart horizon only sets the view. Both dates search 52 weeks. Run `node --test test_scenarios.js` to check the arithmetic and supported queries.

## Decision

Test a weekly 8% reduction in remaining night waivers and verify whether the 16 stores can operate at ₹2,000 per shift. Separately test fewer shifts in Gurugram and Hyderabad. Measure all-hours contribution and delivery times before expanding. The experiment randomized the waiver only. It cannot measure the effect of launching or closing the whole service.

### Six-month operating outlook

The [decision brief](output/pdf/Night_Owl_Brief.pdf) covers current performance, unchanged policy, all weekly waiver cuts from 6% to 15%, operating costs and the CFO decision. The [full report](output/pdf/Zippto_Night_Owl.pdf) also shows all 26 weeks of free shares on page 5 and ends with the same memo.

| Policy at flat demand | Next 13 weeks | Next 26 weeks |
|---|---:|---:|
| No changes | −₹11.08 lakh | −₹22.17 lakh |
| Cut remaining waivers by 8% each week | −₹9.35 lakh | −₹17.07 lakh |
| Also reduce each shift from ₹2,300 to ₹2,000 | −₹4.98 lakh | −₹8.34 lakh |
| Also save ₹3 per rider delivery and ₹1 on packaging | −₹3.19 lakh | −₹4.81 lakh |

[All 550 operating cases](results/operating_cases.csv) cover 11 waiver policies including no change, five demand paths, five shift costs and two variable-cost assumptions. Fields ending in _pct use percentages. Each case keeps all 16 stores open. The cost targets are illustrative and assume service quality holds. Under the final policy at 1% sustained weekly demand growth, six-month contribution reaches +₹3.20 lakh.

### Alternative with fewer open stores

[Report pages 10–15](output/pdf/Zippto_Night_Owl.pdf#page=10) compare restoring the ₹25 fee and reducing night shifts. At flat demand, retaining all current policies costs ₹22.17 lakh in night contribution over 26 weeks. Cutting remaining waivers by 10% weekly brings the loss to ₹16.50 lakh. Testing 14 night stores for four weeks and 12 thereafter, alongside the fee change, lowers it to ₹7.09 lakh.

| Underlying weekly demand growth with both changes | First 13 weeks | First 26 weeks | First nonnegative week | Recover launch and subsequent losses |
|---|---:|---:|---:|---:|
| −1.5% | −₹7.07 lakh | −₹15.90 lakh | Beyond 52 weeks | Beyond 52 weeks |
| Flat | −₹4.72 lakh | −₹7.09 lakh | Beyond 52 weeks | Beyond 52 weeks |
| +1% for eight weeks only | −₹3.30 lakh | −₹3.61 lakh | Week 27 | Beyond 52 weeks |
| +1% sustained | −₹2.99 lakh | +₹14,268 | Week 12 | Week 37 |
| +2% sustained | −₹1.11 lakh | +₹8.72 lakh | Week 8 | Week 24 |

The pilot assumes 87.1% of orders losing a waiver switch to paid delivery. Of orders still placed at a paused site, 80% move to another store at ₹5 extra each. Each paused night saves 75% of ₹2,300. The model uses historical store shares and pooled order economics, with no additional capacity investment. These inputs need operational testing. The eight launch weeks do not support a probability of profitability.

Run `python night_outlook.py` using the published aggregates to reproduce [policy comparisons](results/outlook_cases.csv), [weekly calculations](results/outlook_weekly.csv) and [historical stress tests](results/outlook_replay.csv). Amounts in the CSVs are rupees, rates are fractions, and blank milestone cells mean no crossing within 52 weeks. The [model](night_outlook.py) charges for lost volume after each change in sequence. Week 1 starts on 23 November 2026. The 26-week results exclude the prior ₹6.32 lakh loss. Full recovery includes it.

### Recorded results

| Metric | Before launch, 3 Aug to 27 Sep | After launch, 28 Sep to 22 Nov | After launch, night only |
|---|---:|---:|---:|
| Delivered orders | 143,255 | 173,726 | 29,343 |
| AOV | ₹576.79 | ₹558.37 | ₹475.08 |
| Contribution per order | ₹97.48 | ₹77.13 | -₹21.52 |
| Total contribution | ₹139.64 lakh | ₹133.99 lakh | -₹6.32 lakh |

All windows are in 2026, in IST. Night begins at 00:00 and ends before 04:00. The other 20 hours count as day. Costs cover the items in the supplied sheet. These results exclude corporate overhead and any future value from customer retention.

## Explore the evidence

| Area | Files and interpretation |
|---|---|
| M1 · Data quality | [Cleaning audit](results/quality.md) and [independent CSV checks](CSV_AGENTS.md) cover all six inputs. |
| M2 · Unit economics | [Four-page comparison](output/pdf/Zippto_Unit_Economics_16_Weeks.pdf) and [weekly city totals](results/city_week.csv). The full calendar contains 896 scheduled store-nights. |
| M3 · Business questions | [Answer table](answers.md) with one SQL query per result. [Complete SQLite calculations](answers.sql) and [runner](night_owl.py). |
| M4 · Fee waiver | [Balance](results/balance.csv), [diagnostics](results/diagnostics.json), [effects](results/effects.csv), [adjustment](results/adjusted.csv) and [weekly estimates](results/weekly.csv). Report pages 7 and 8 explain the analysis. |
| M5 · Dashboard | Filter by city, store, day/night, week and assignment. Select a city to drill into stores or a weekly bar to filter. Download the displayed table. Experiment and forecast tabs are network-wide. |
| M6 · Decision | [One-page CFO memo](output/pdf/CFO_Memo.pdf). |
| M7 · AI judgment | Page 16 of the [report](output/pdf/Zippto_Night_Owl.pdf) describes an AI indexing error, its correction and the independent checks. |
| Bonus · Day behavior | [Customer cohorts](results/day_cohorts.csv) compare night buyers with customers without night orders, including zero-order users. Differences are night buyers less everyone else. This is an observational comparison. |
| Bonus · Forecast | [Four weekly estimates](results/forecast.csv) and [backtest results](results/diagnostics.json). The last observed week had the lowest mean absolute error in four rolling one-week tests. The low and high scenarios repeat historical extremes. |
| Bonus · Chat | Open **Ask the data** in the dashboard. Ask “Which city has the lowest night margin?” then “What about Mumbai?” or “Night orders by week”. The browser uses metric rules and a small nearest-example text classifier. Answers use aggregate lookups. It has no external model, account access or ability to run arbitrary SQL. |

## How to interpret the experiment

- The randomized unit is a customer. The two groups had 21,098 free and 20,902 control assignees. All night treatment orders paid ₹0 and all night control orders paid ₹25. Pre-launch labels indicate eventual assignment.
- Night orders per assigned user rose by **14.85%** (95% interval 10.09% to 19.83%). Conversion moved by +0.35 percentage points (p = 0.377). Orders per buyer rose, although this is conditional on a post-treatment choice.
- With shifts held fixed, night contribution before store costs **fell ₹12.48 per assigned user** (95% interval -₹14.16 to -₹10.80). The effect on all-hours contribution before store costs was -₹7.47 per user. Allocated margins include the store-night cost shared equally among observed deliveries and depend on both groups’ demand.
- The early advantage of 0.0180 additional orders per person per week shrank to 0.0061. The paired late-minus-early contrast was -0.0119 (95% interval -0.0159 to -0.0079). Novelty is plausible. This pattern cannot identify the reason.
- In the experiment tables `diff` means free less control. The exceptions are relative lift in percent and the decay contrast. The conversion difference is in percentage points. Intervals use large-sample user-level errors, a ratio influence function for order-weighted outcomes and log scale for relative lift. Weekly and secondary tests are exploratory. A displayed p-value of zero denotes numerical underflow.
- Baseline activity and tenure showed small imbalances. Regression adjustment with centered baseline covariates, interactions and HC1 errors kept the frequency and margin results similar. See [analysis code](analysis.py).

## Reproduce

The public site needs no input files. To rebuild from source, place the [original v1.1 ZIP](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip) in the project root as `zippto_night_owl_v1.1.zip`. Keep the archive private. Python 3.11 or later is required.

```sh
python -m pip install -r requirements.txt
python run_agents.py --run runs/check1
python night_owl.py
python analysis.py runs/check1
python -m unittest -v test_agents test_results test_outlook
python night_trends.py runs/check1
python habit.py runs/check1
python report.py runs/check1
python chat_data.py runs/check1
python -m unittest test_basket
```

These commands assume a fresh checkout. For another run use a new directory throughout. The PDF scripts use Segoe UI fonts under `C:/Windows/Fonts`. The other steps are independent of these fonts. The narratives describe this specific release. Review them before applying the scripts to another dataset.

### Dashboard

[Weekly results by fee](results/habit_by_fee.csv) split the launch and first-night comparisons by assignment. Both are descriptive because taking up night delivery can depend on the offer. The [randomized estimates](results/habit_effects.csv) include all 42,000 assigned users. Two-sided Welch tests compare user-level outcomes. Rates use percentage points and order counts use orders per assigned customer. The two early-return outcomes count users who both tried nights by 25 October and met the return criterion, with all assigned customers in the denominator. Confidence intervals are unadjusted for multiple comparisons.

The [Experiment tab](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html#experiment) compares two outcomes from one fee test. Select any week in the delivery fee chart to see night orders per 1,000 assigned users. The adjacent before-and-after table shows all-hours weekly orders per 100 assigned customers, including users who placed zero orders. The comparison covers 3 August to 27 September and 28 September to 22 November 2026. The ₹25 group contributed ₹7.47 more per customer during the eight weeks after launch, before shared store costs.

[Experiment 2](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html?study=2#experiment) tracks weekly returns after the first night order for buyers with 28 days of follow-up. Its table compares days with a delivered purchase, orders per assigned customer and average basket value over the same eight-week windows. Multiple orders on one IST date count as one purchase day. Visits without a purchase were unobserved. Repeat night ordering means at least one night order in each of two or more distinct launch weeks. The eight weeks of data cannot establish whether the behaviour continues after the offer ends.

[Experiment 5](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html?study=5#experiment) compares [daytime orders and average order value](output/Experiment_5_Daytime_Orders_AOV.csv) among night buyers. Section 5.1 uses all 8,968 night buyers across the two eight-week periods. Section 5.2 follows 7,496 buyers over days −28 to −1 and +1 to +28 around their own first night purchase. Both count deliveries placed from 04:00 until midnight IST. The night fee identifies the assignment group. Selecting only people who tried night delivery makes this comparison descriptive.

[Weekly customer frequency](results/habit_weekly.csv) includes all 8,968 night buyers in each calendar week, even when inactive. Among 7,775 who also ordered before launch, weekly orders rose from 0.498 to 0.881. Average daytime orders for that subgroup fell from 0.498 to 0.473.

[The analysis](habit.py) also follows the 7,496 customers whose first night order fell between 28 September and 25 October 2026. It excludes that whole IST date and compares days −28 to −1 with days +1 to +28. In the next four weeks 5,910 ordered at night again and 93 did so in every week. Selecting customers by night use can inflate the apparent change. These comparisons cannot establish whether the service created a habit. The randomized fee test is documented separately in the report. In [Forecast](https://sdiganth102-tech.github.io/zippto-night-owl/streamlit.html#forecast), choose **Weekly returns** to inspect both sets of weekly counts for either fee group.

The [basket sensitivity](results/basket_growth.json) uses the 0.345% increase between the first and last four weeks of night AOV. The equivalent compounded weekly rate is about 0.086%. The 95% interval for the rupee difference uses a customer-clustered standard error for the two average baskets. It includes zero and does not capture common shocks. With 3,538 orders a week, the current fee mix and costs, AOV must reach ₹584.62. The [model](basket_model.py) starts at pooled AOV and adds ₹0.22 to contribution per ₹1 increase in basket value. The algebraic week 242 crossing lies well beyond the 52-week scenario horizon. It is unsuitable as a planning date.

Open **Ask the data** or use the `#chat` fragment. Ask “What is the CSV status?”, “What experiments have we run?”, “Which tests are proposed?” or “What happens if nothing changes for six months?”. Follow a saved case with “What about 8% cuts?” and “And ₹2,000 shifts?”. The assistant uses rules and local data. Saved results reflect the last verified export, with no access to private order records or a live database.

To include another experiment, add its name, status (Proposed, Running or Completed), keywords, public summary and source path to [the experiment register](results/experiments.json). Review the summary for aggregate-only details. Rebuild after the CSV checker, analysis and scenario scripts using `python chat_data.py runs/check1`. Run `node --test test_assistant.js test_scenarios.js` to check answers and follow-ups before deploying. New studies can be found by name or keywords. The detailed metric calculations are specific to the original fee trial.

The Streamlit entry point uses the [stlite browser runtime](https://github.com/whitphx/stlite) on GitHub Pages. It renders a self-contained interactive component built from the same CSS, JavaScript and aggregates as the fast browser version. The first Streamlit load downloads the runtime. Use the fast version on slow networks.

```sh
python -m pip install -r docs/requirements.txt
python -m streamlit run docs/streamlit_app.py
```

For a local lightweight server run `python -m http.server 8000 --directory docs`. The aggregate data contains no order, rider or customer identifiers. The smallest displayed group has 53 buyers. All repeat rates use distinct buyers in the specific selection. The current release has zero idle store-nights. A guard stops the dashboard export if that changes, while the unit economics model always charges the full calendar.

## Three walkthrough questions

**Why normalize timestamps before removing duplicates?** Only 1,133 copies are exact. City aliases and UTC formatting hide another 2,569. Conflicting normalized events halt processing. Refund IDs retain their -R suffix until after deduplication.

**How does margin work?** Multiply GMV after discounts by 22%, add fees received, then deduct rider cost, ₹7 packaging and ₹2,300 per enabled store per night. Net GMV deducts refunds once. The supplied revenue rule uses gross GMV less discounts. The appendix shows a refund sensitivity.

**Could the result be wrong?** The randomization protects the fee comparison under the usual assumptions. Shared capacity, customer selection in buyer-only measures, short follow-up and multiple comparisons limit interpretation. A separate randomized coverage test is needed to assess closing stores.
