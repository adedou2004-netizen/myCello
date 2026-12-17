/* Presentation only. The learner and the isolated demo supply their own state. */
(function(root){
  "use strict";
  const percent=new Intl.NumberFormat(undefined,{style:"percent",maximumFractionDigits:1});
  const pct=n=>n==null?"—":percent.format(n);
  const shortDate=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric"}).format;
  const date=new Intl.DateTimeFormat(undefined,{year:"numeric",month:"short",day:"numeric"}).format;
  const labels={hear:"Hear",speak:"Speak",draw:"Draw",review:"Review",lesson:"Lesson"};
  const periods={today:"Today",week:"7 days",month:"30 days",quarter:"90 days",all:"All time"};
  const number=(n,unit)=>n+" "+unit+(n===1?"":"s");

  function ring(fill,inside){
    return `<div class="stat-ring" style="--fill:${fill}"><div>${inside}</div></div>`;
  }
  function table(label,headers,rows){
    return `<details><summary>${label}</summary><div class="stat-table" tabindex="0" role="region" aria-label="${label}">
      <table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(row=>`<tr><th scope="row">${row[0]}</th>${row.slice(1).map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>
      </div></details>`;
  }
  function vocabulary(v){
    const learned=v.saved?v.learned/v.saved:null;
    const edge=v.saved?(v.learned+v.learning)/v.saved:0;
    const fill=v.saved?`conic-gradient(var(--learned) ${learned*100}%,var(--learning) 0 ${edge*100}%,var(--unknown) 0)`:"var(--empty)";
    return `<h2>Vocabulary overview</h2><div class="stat-summary">
      ${ring(fill,`<b>${v.saved}</b> saved`)}
      <div class="stat-legend">
        <div><i class="dot learned"></i>Learned <strong>${v.learned}</strong></div>
        <div><i class="dot learning"></i>Still learning <strong>${v.learning}</strong></div>
        <div><i class="dot unknown"></i>Unclassified <strong>${v.unclassified}</strong></div>
      </div></div>
      <p class="stat-note">${v.saved?pct(learned)+" learned":"No saved words yet"} · ${v.pending} pending verification</p>`;
  }
  function goalView({recognized,goal,remaining,encountered,history}){
    const fraction=Math.min(1,recognized/goal);
    return `<div class="stat-heading"><button type="button" id="editStatsGoal" aria-controls="statsGoalForm" aria-expanded="false">Edit goal</button></div>
      <div class="stat-summary">
      ${ring(`conic-gradient(var(--learned) ${fraction*100}%,var(--empty) 0)`,`<b>${recognized}</b> of ${goal}`)}
      <div><strong>${remaining?remaining+" Hanzi to go":"Goal reached"}</strong>
        <p>Single Hanzi matched by ear without hints.</p><p>${encountered} encountered in saved words.</p></div></div>
      <form id="statsGoalForm" hidden><label for="statsGoal">Hanzi goal on this device</label>
        <div class="row"><input id="statsGoal" type="number" required min="1" max="100000" step="1" value="${goal}"><button type="submit">Save goal</button></div>
      </form><div id="statsGoalStatus" role="status"></div>
      ${history.length?table("Recognition by date",["Local date","Total recognized"],history.map(p=>[date(p.day),p.count])):"<p class='stat-note'>No qualifying Hear answers yet.</p>"}`;
  }

  // The line breaks where a period has no graded review. A single observation is a dot.
  function trace(points,colour){
    let path="",dots="",drawing=false;
    for(const point of points){
      if(!point){drawing=false;continue}
      const [x,y]=point;
      path+=(drawing?"L":"M")+x+" "+y;
      if(points.length<=40)dots+=`<circle cx="${x}" cy="${y}" r="2.4" fill="${colour}"/>`;
      drawing=true;
    }
    return `<path d="${path}" stroke="${colour}" stroke-width="2" fill="none"/>${dots}`;
  }
  function chart(markup,first,last,maximum){
    const fmt=new Date(first).getFullYear()===new Date(last).getFullYear()?shortDate:date;
    return `<div class="stat-chart" aria-hidden="true">
      <span>${maximum}</span><span>0</span>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none">
        <path d="M0 5H300 M0 50H300 M0 95H300" fill="none" stroke="#dce3ec" stroke-width="1"/>
        ${markup}</svg>
      <div><span>${fmt(first)}</span><span>${first===last?"":fmt(last)}</span></div></div>`;
  }
  function growthView({growth,vocabulary:v}){
    const legend=`<div class="stat-key"><span><i class="dot learning"></i>${v.saved} saved</span><span><i class="dot learned"></i>${v.learned} learned</span></div>`;
    if(growth.length<2)return `${legend}<p class="stat-note">${growth.length?
      "Tracking since "+date(growth[0].at)+". A second recorded day will show a trend.":
      "Daily totals start with your next vocabulary or practice save."}</p>`;
    const first=growth[0].at,last=growth.at(-1).at;
    const max=growth.reduce((n,p)=>Math.max(n,p.saved),0);
    const line=(key,colour)=>trace(growth.map(p=>[4+292*(p.at-first)/(last-first),95-90*p[key]/(max||1)]),colour);
    return `${legend}
      ${max?chart(line("saved","var(--learning)")+line("learned","var(--learned)"),first,last,max):""}
      <p class="stat-note">Since ${date(first)} · Lines connect recorded days only.</p>
      ${table("Recorded totals",["Date","Saved","Learned"],growth.map(p=>[date(p.at),p.saved,p.learned]))}`;
  }
  function barChart(bins,key){
    const width=300/bins.length,max=Math.max(...bins.map(b=>b[key]));
    if(!max)return "";
    const bars=bins.map((b,i)=>{
      const h=90*b[key]/max,w=Math.min(34,width*.72);
      return `<rect x="${(i+.5)*width-w/2}" y="${95-h}" width="${w}" height="${h}" rx="2" fill="var(--learning)"/>`;
    }).join("");
    return chart(bars,bins[0].start,bins.at(-1).end,max);
  }
  function activityView({activity,firstEvent},period){
    const {bins,total,daysPerBar}=activity;
    const picker=`<select id="statsPeriod" aria-label="Practice, quiz and review chart period">${Object.entries(periods).map(([key,title])=>
      `<option value="${key}" ${period===key?"selected":""}>${title}</option>`).join("")}</select>`;
    const heading=`<div class="stat-heading"><label for="statsPeriod">Chart period</label>${picker}</div>`;
    if(!total)return heading+`<p>${firstEvent?"No recorded practice in this period.":"No recorded practice yet."}</p>`;
    const units=daysPerBar===1?"Daily":daysPerBar===7?"Weekly":(daysPerBar/7)+" weeks per bar";
    const totals=key=>bins.reduce((sum,b)=>sum+b[key],0);
    return heading+`<p><strong>${number(total,"attempt")}</strong> · ${units}</p>
      ${barChart(bins,"total")}
      <div class="stat-key"><span>Review ${totals("review")}</span><span>Lesson ${totals("lesson")}</span><span>Quiz ${totals("quiz")}</span></div>
      <p class="stat-note">Records from ${date(firstEvent)} · Earlier activity may be missing.</p>
      ${table("Attempts by date",["From","Total","Review","Lesson","Quiz"],bins.map(b=>[date(b.start),b.total,b.review,b.lesson,b.quiz]))}`;
  }
  function performanceView({performance},period){
    const scores=[["Hear",performance.hear],["Draw · guided stroke order",performance.draw]].map(([label,t])=>
      `<div class="stat-score"><div class="stat-heading"><strong>${label}</strong><b>${pct(t.accuracy)}</b></div>
      ${t.graded?`<div class="stat-track" aria-hidden="true"><div style="width:${100*t.accuracy}%"></div></div>
        <p>${t.correct} correct · ${t.incorrect} incorrect · ${t.graded} graded</p>`:"<p>No graded practice yet.</p>"}</div>`).join("");
    const voice=performance.speak.ungraded;
    return `<p class="stat-note">${periods[period]}</p>${scores}
      <strong>Speak · ungraded</strong><p>${voice?number(voice,"recording"):"No recorded practice yet."}</p>
      ${table("All quiz results",["Quiz","Graded","Ungraded","Skipped"],Object.entries(performance).map(([k,t])=>[labels[k],t.graded,t.ungraded,t.skipped]))}`;
  }
  function reviewView({review:r,activity},period){
    const {bins,review}=activity;
    const delayed=r.observed;
    const trend=review.graded?trace(bins.map((b,i)=>b.accuracy==null?null:[(i+.5)*300/bins.length,95-90*b.accuracy]),"var(--learned)"):"";
    return `
      <div class="stat-counts"><span><b>${r.due}</b> Due now</span><span><b>${r.graded}</b> Reviews today</span><span><b>${r.hasHistory?r.streak:"—"}</b> Day streak</span></div>
      <p>Self-assessed recall today · <strong>${pct(r.accuracy)}</strong></p>
      <p>Delayed recall · <strong>${delayed.graded?pct(delayed.accuracy)+" ("+delayed.correct+"/"+delayed.graded+")":"Not yet measured"}</strong></p>
      <p class="stat-note">All unaided reviews at least 24 hours after the previous review of that word.</p>
      <h3>Self-assessed recall · ${periods[period]}</h3>
      ${trend?`<p><strong>${pct(review.accuracy)}</strong> · ${review.correct} of ${number(review.graded,"review")}</p>
        ${bins.filter(b=>b.graded).length>1?chart(trend,bins[0].start,bins.at(-1).end,"100%"):""}
        <details><summary>Review volume · ${periods[period]}</summary>${barChart(bins,"graded")}</details>
        ${table("Review activity and accuracy",["From","Reviews","Recalled","Accuracy"],bins.map(b=>[date(b.start),b.graded,b.correct,pct(b.accuracy)]))}`:"<p>No graded reviews in this period.</p>"}`;
  }
  function practiceView(mistakes,escape,reading){
    const words=mistakes.map(({word,total,byActivity})=>
      `<li><strong lang="zh-Hans">${escape(word.simplified)}</strong>
       <div><b>${escape(reading(word.pinyin||""))}</b> ${escape(word.meaning||"")}
       <p>${number(total,"mistake")} · ${Object.entries(byActivity).map(([k,n])=>labels[k]+" "+n).join(" · ")}</p></div></li>`);
    return `<p class="stat-note">Two or more recorded mistakes · All time</p>
      ${words.length?`<ol>${words.slice(0,4).join("")}</ol>`:"<p>No repeated mistakes recorded yet.</p>"}
      ${words.length>4?`<details><summary>Show ${words.length-4} more</summary><ol>${words.slice(4).join("")}</ol></details>`:""}`;
  }

  const panels={
    progress:"Listening goal",growth:"Vocabulary growth",activity:"Practice activity",
    performance:"Quiz performance",review:"Review &amp; retention",practice:"Words needing practice"
  };
  function quizSummary({hear,draw,speak}){
    const scores=[];
    if(hear.graded)scores.push("Hear "+pct(hear.accuracy));
    if(draw.graded)scores.push("Guided Draw "+pct(draw.accuracy));
    if(scores.length)return scores.join(" · ");
    if(speak.ungraded)return number(speak.ungraded,"recording");
    return "No graded results";
  }
  function mount(container,{read,saveGoal,period,changePeriod,escape,reading,expanded={},remember=()=>{}}){
    const section=id=>container.querySelector("#stats-"+id);
    const summary=read(period);

    container.innerHTML='<section id="stats-vocabulary" class="card">'+vocabulary(summary.vocabulary)+'</section>';
    for(const [key,title] of Object.entries(panels)){
      const open=expanded?.[key]===true;
      container.insertAdjacentHTML("beforeend",`<section id="stats-${key}" class="card stat-panel">
        <h2><button type="button" class="stat-toggle" aria-expanded="${open}" aria-controls="stat-body-${key}">
          <span>${title}</span><span class="stat-value"></span>
        </button></h2>
        <div class="stat-body" id="stat-body-${key}" ${open?"":"hidden"}></div></section>`);
      const button=section(key).querySelector("button");
      const body=section(key).querySelector(".stat-body");
      button.onclick=()=>{
        body.hidden=!body.hidden;
        button.setAttribute("aria-expanded",String(!body.hidden));
        button.focus({preventScroll:true});
        remember(key,!body.hidden);
      };
    }
    function update(key,value,html){
      const panel=section(key);
      panel.querySelector(".stat-value").textContent=value;
      const body=panel.querySelector(".stat-body");
      body.innerHTML=html;
      return body;
    }
    const v=summary.vocabulary;
    update("growth",v.saved+" saved · "+v.learned+" learned",growthView(summary));
    const count=summary.mistakes.length;
    update("practice",count?number(count,"word"):"None yet",practiceView(summary.mistakes,escape,reading));
    function showGoal(data){
      const panel=update("progress",data.recognized+" / "+data.goal+" Hanzi",goalView(data));
      const edit=panel.querySelector("#editStatsGoal"),form=panel.querySelector("form"),input=form.querySelector("input");
      edit.onclick=()=>{
        form.hidden=!form.hidden;
        edit.setAttribute("aria-expanded",String(!form.hidden));
        edit.textContent=form.hidden?"Edit goal":"Cancel";
        input.value=data.goal;
        if(!form.hidden)input.focus();
      };
      form.onsubmit=event=>{
        event.preventDefault();
        try{
          saveGoal(input.valueAsNumber);
          showGoal(read(period));
          panel.querySelector("#editStatsGoal").focus();
          panel.querySelector("#statsGoalStatus").textContent="Goal saved.";
        }catch(error){panel.querySelector("#statsGoalStatus").textContent=error.message}
      };
    }
    function showPeriod(data){
      const scope=" · "+periods[period];
      update("activity",number(data.activity.total,"attempt")+scope,activityView(data,period));
      update("performance",quizSummary(data.performance)+scope,performanceView(data,period));
      update("review",data.review.due+" due · "+data.review.graded+" today",reviewView(data,period));
      const picker=section("activity").querySelector("select");
      picker.onchange=()=>{
        period=picker.value;
        changePeriod(period);
        showPeriod(read(period));
        section("activity").querySelector("select").focus({preventScroll:true});
      };
    }
    showGoal(summary);
    showPeriod(summary);
  }
  root.StatsDashboard={mount};
})(globalThis);
