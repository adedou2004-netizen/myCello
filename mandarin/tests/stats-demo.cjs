"use strict";
// Run with node mandarin/tests/stats-demo.cjs. The generated file has no app boot,
// network clients or browser storage. Its synthetic records exist only in memory.
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");

function fixture(kind,seed,now=Date.now()){
  const db={entries:[],lessons:[],reviews:{},examples:[],palace:{}};
  if(kind==="empty")return db;
  const sparse=kind==="sparse";
  const size=sparse?18:164;
  const learned=sparse?2:71;
  const started=sparse?12:125;
  let randomSeed=732;
  function random(){
    randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;
    return randomSeed/4294967296;
  }
  function at(days){
    const d=new Date(now);
    d.setDate(d.getDate()-days);
    return days?d.setHours(17,0,0,0):now;
  }
  for(const [i,[simplified,pinyin,meaning]] of seed.slice(0,size).entries()){
    const id="fiction-"+i;
    db.entries.push({id,simplified,pinyin,meaning:i>=size-(sparse?1:3)?"":meaning,
      status:i<learned?"review":"learning",srsEligible:i<learned,
      ...(i>=12&&i<15?{dictionarySubmissionId:"demo-"+i,dictionaryResolution:{status:"pending"}}:{})});
    if(i<learned)db.reviews[id]={next:at(0)+(i%4===0?-1:1)*86400000};
  }
  const events=[];
  db.learningActivity={version:1,hanziGoal:180,events};
  const points=[];
  if(!sparse)db.vocabularyHistory={version:1,points};
  function add(entry,when,skill,outcome,hint=false){
    const context=skill==="recall"?"review":skill==="recognition"?"lesson":"quiz";
    const method=({hear:"choice",draw:"stroke-order",speak:"recording"})[skill]||"self";
    events.push({id:"fiction-event-"+events.length,at:when,entryId:entry.id,hanzi:entry.simplified,
      context,skill,method,outcome,hint});
  }
  if(sparse){
    add(db.entries[1],at(12),"hear","correct");
    add(db.entries[0],at(3),"recall","incorrect",null);
    add(db.entries[0],at(1),"recognition","incorrect",true);
    return db;
  }
  let saved=18,known=4;
  for(let days=started;days>=0;days--){
    if(days>5&&days<started&&random()<.23)continue;
    const progress=1-days/started;
    // New sets arrive in batches. Learned totals can slip after missed reviews.
    if(days%10===0||days===0)saved=Math.min(size,18+Math.ceil((size-18)*progress));
    const expected=4+(learned-4)*progress;
    known=days===0?learned:Math.min(learned,Math.max(3,Math.round(expected+3*Math.sin(days/7)+random()*2)));
    const end=at(days);
    points.push({at:end,saved,learned:known});
    const count=6+Math.floor(random()*24);
    const midnight=new Date(end).setHours(0,0,0,0);
    for(let i=0;i<count;i++){
      const skill=["recall","recall","recall","recognition","recognition","hear","hear","draw","speak"][Math.floor(random()*9)];
      const limit=skill==="recall"?known:saved;
      const entry=db.entries[Math.floor(random()*limit)];
      const when=Math.max(midnight,end-(count-i)*15000);
      if(skill==="speak")add(entry,when,skill,"ungraded",null);
      else if(skill==="draw")add(entry,when,skill,"correct",true);
      else{
        const chance=.63+.25*progress-(entry.id.endsWith("3") ? .16 : 0);
        add(entry,when,skill,random()<chance?"correct":"incorrect",skill!=="hear"&&random()<.18);
      }
    }
  }
  return db;
}

function createDemo(){
  const source=read("index.html");
  const seed=JSON.parse(source.match(/^const SEED=(\[.*\]);$/m)[1]);
  const styles=source.match(/<style>([\s\S]*?)<\/style>/)[1];
  const logo=fs.readFileSync(path.join(root,"design-references/mylexigo-logo.png")).toString("base64");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title>Fictional Stats demo · myLexiGo Mandarin</title>
<style>${read("lessons.css")}\n${styles}
body{height:auto;padding-bottom:12px}header{position:static}
.demo-bar{max-width:720px;margin:auto;display:flex;gap:10px;align-items:center;justify-content:space-between;color:var(--mandarin-navy)}
.demo-bar img{width:clamp(86px,24vw,145px)}
.demo-bar select{width:auto;padding:6px;min-height:44px;font-size:14px}
.demo-bar label{font-size:14px;color:inherit;margin:0}
.demo-note{background:#e7f4dd;color:#185521;text-align:center;font-size:14px;padding:6px;margin:0}
</style></head><body>
<header><div class="demo-bar"><img src="data:image/png;base64,${logo}" alt="myLexiGo">
<label for="scenario">Stats demo</label><select id="scenario"><option value="populated">Populated</option><option value="sparse">Sparse</option><option value="empty">Empty</option></select></div></header>
<p class="demo-note">Fictional activity · Changes stay in this preview</p>
<main id="app"><div id="dashboard" class="stats-dashboard"></div></main>
<script>${read("learning-stats.js")}\n${read("stats-dashboard.js")}
const makeFixture=${fixture.toString()};
const seed=${JSON.stringify(seed.slice(0,164)).replaceAll("<","\\u003c")};
const scenario=document.querySelector("#scenario");
const preferences={populated:{},sparse:{},empty:{}};
function show(){
  const now=Date.now();
  const expanded=preferences[scenario.value];
  let db=makeFixture(scenario.value,seed,now);
  StatsDashboard.mount(document.querySelector("#dashboard"),{
    expanded,remember:(key,open)=>{expanded[key]=open},
    period:"all",changePeriod:()=>{},
    saveGoal:value=>{db=LearningStats.setGoal(db,value)},
    read:period=>LearningStats.summarize({database:db,words:db.entries,period,now,
      dictionaryStatus:word=>word.dictionaryResolution?.status||"local",
      due:Object.values(db.reviews).filter(r=>r.next<=now).length}),
    escape:value=>{const node=document.createElement("span");node.textContent=value;return node.innerHTML},
    reading:value=>value
  });
}
scenario.onchange=show;show();
</script></body></html>`;
}
module.exports={fixture,createDemo};
if(require.main===module){
  const destination=path.join(root,"..","artifacts","v1-stage3");
  fs.mkdirSync(destination,{recursive:true});
  fs.writeFileSync(path.join(destination,"stats-demo.html"),createDemo());
}
