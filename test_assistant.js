const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const createAssistant=require("./docs/assistant.js");
const data=require("./docs/metrics.json");
const ref=JSON.parse(fs.readFileSync("./docs/chat-data.js","utf8").trim().slice("const chatData = ".length,-1));
const chat=()=>createAssistant(data,ref);
test("CSV answers reconcile with the checked totals",()=>{
  const assistant=chat();
  for(const [q,expected] of [
    ["Current status of the CSVs?",/3,40,249 → 3,16,981/],
    ["What did we do with duplicates?",/3,702/],
    ["How did you handle negative refunds?",/10,005/],
    ["How many UTC timestamps?",/1,02,224/],
    ["Which city names changed?",/1,02,359/],
    ["How many cancellations were removed?",/8,661/],
    ["Current status?",/6\.32 lakh/],
    ["Are night orders making money?",/21\.52/],
    ["Why are we losing money at night?",/70\.23/]
  ]){
    const answer=assistant.answer(q);
    assert.match(answer.body,expected,q);
    assert.ok(fs.existsSync(answer.path));
  }
});
test("Measured results, future plans, follow-ups and running tests",()=>{
  const assistant=chat();
  assert.match(assistant.answer("What experiments have we run?").body,/14\.85%/);
  assert.match(assistant.answer("What about AOV?").body,/0\.708/);
  assert.match(assistant.answer("Was conversion significant?").body,/0\.377/);
  assert.match(assistant.answer("Did the effect fade?").body,/66%/);
  assert.match(assistant.answer("What future experiments should we run?").body,/Waiver withdrawal/);
  assert.match(assistant.answer("Which tests are running?").body,/No experiment/);
  assert.match(assistant.answer("What did we learn from free delivery?").body,/12\.48/);
  assert.match(assistant.answer("Did the experiment work in week 16?").body,/week 16/);
});
test("Operating cases support follow-up questions and reject missing inputs",()=>{
  const assistant=chat();
  assert.match(assistant.answer("What if nothing changes?").body,/22\.17 lakh/);
  assert.match(assistant.answer("What about 8% cuts?").body,/17\.07 lakh/);
  assert.match(assistant.answer("8% cuts, ₹2,000 shifts and 1% growth").body,/0\.84 lakh/);
  assert.match(assistant.answer("And save ₹4 per order?").body,/3\.20 lakh/);
  assert.match(assistant.answer("10% cut with 14 then 12 stores and 1% growth").body,/0\.14 lakh/);
  assert.match(assistant.answer("Compare 6% to 15% over six months").body,/15\.59 lakh/);
  assert.equal(assistant.answer("12 stores for six months").kind,"Choose a scenario");
  assert.equal(assistant.answer("Mumbai next quarter").kind,"Choose a scenario");
  assert.equal(assistant.answer("What if shift cost falls to ₹1,500?").kind,"Choose a scenario");
  assistant.reset();
  for(const q of ["Night orders by week","What about Mumbai?","Compare 8% and 10% weekly cuts","What if demand grows 2%?"])
    assert.equal(assistant.answer(q),null,q);
});
test("New study entries are searchable by name without changing the assistant",()=>{
  const study={name:"Extra slot",status:"Running",keywords:["late slot"],summary:"Measurement pending.",source:"results/weekly.csv"};
  const assistant=createAssistant(data,{...ref,studies:[...ref.studies,study]});
  assert.match(assistant.answer("How is the late slot test going?").body,/Measurement pending/);
  assert.match(assistant.answer("Which tests are running?").body,/Extra slot/);
});
