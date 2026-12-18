const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {JSDOM}=require("jsdom");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const words=[{simplified:"谁",pinyin:"shéi"},{simplified:"来",pinyin:"lái"}];

function fixture(t,entries,fetch,cache){
  const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  const dom=new JSDOM(read("pronunciation/index.html"),{
    url:"https://fixture.test/pronunciation/?word=谁&pinyin=shéi",runScripts:"outside-only"
  });
  t.after(()=>{dom.window.dispatchEvent(new dom.window.Event("pagehide"));dom.window.close()});
  const w=dom.window,$=key=>w.document.getElementById(key),spoken=[],played=[];
  w.localStorage.setItem("mandarinAppV2",JSON.stringify({entries}));
  if(cache)w.localStorage.setItem("mandarinPublishedLessonCatalogV1",JSON.stringify(cache));
  w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>{}});
  w.fetch=fetch;
  w.Blob=Blob;
  w.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  w.speechSynthesis={speak:v=>spoken.push(v),cancel(){}};
  w.AudioContext=class{
    async resume(){}
    async decodeAudioData(data){
      const value=new Uint8Array(data)[0];
      if(!value)throw Error("bad audio");
      return {value,duration:1,sampleRate:16000,getChannelData:()=>new Float32Array([.2,-.4])};
    }
    createBufferSource(){return {connect(){},start(){played.push(this.buffer.value)},stop(){}}}
  };
  w.eval(read("shared-lessons.js"));
  const run=require("node:vm").runInContext,ctx=dom.getInternalVMContext();
  run(w.document.querySelector("script:not([src])").textContent,ctx);
  return {w,$,played,spoken,run:code=>run(code,ctx)};
}
const audio=value=>({ok:true,blob:async()=>new Blob([Uint8Array.of(value)])});

test("Compare uses saved Hear audio and published audio for the selected reading",async t=>{
  const requests=[];
  const cache={payload:{lessons:[{id:id(10),title:"Fixture",published_at:"2025-01-01",sort_order:1,
    members:[{entry_id:id(2),position:1,word:{id:id(2),hanzi:"来",pinyin:"lái",meaning_en:"come",audio_path:"dictionary/lai.mp3"}}]}]}};
  const a=fixture(t,[{simplified:"谁",pinyin:"shuí"},{...words[0],centralDictionaryId:id(1),centralAudioPath:"dictionary/shei.mp3"},words[1]],
    async url=>{requests.push(url);return audio(requests.length)},cache);
  await tick();
  assert.equal(a.$("word").value,"1");
  assert.equal(a.run("reference.value"),1);
  await a.$("playRef").onclick();
  a.$("word").value="2";a.$("word").onchange();
  assert.equal(a.run("reference"),null);
  await tick();
  await a.$("playRef").onclick();
  assert.deepEqual(a.played,[1,2]);
  assert.deepEqual(requests.map(url=>new URL(url).pathname),["shei","lai"].map(s=>"/storage/v1/object/public/man_audio/dictionary/"+s+".mp3"));
});

test("Missing samples use device speech without a reference trace and Mine stays local",async t=>{
  const a=fixture(t,words,async()=>({ok:true,json:async()=>({pinyin:"shéi"})}));
  await tick();
  a.$("playRef").click();
  assert.equal(a.spoken[0].text,"谁");
  assert.equal(a.spoken[0].lang,"zh-CN");
  assert.match(a.$("refStatus").textContent,/device.*waveform/);
  assert.equal(a.run("reference"),null);
  assert.equal(a.run("getPitch(reference).length"),0);
  let stopped=false;
  a.w.navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true}}]})};
  a.w.MediaRecorder=class{
    start(){this.state="recording"}
    stop(){this.state="inactive";this.ondataavailable({data:new Blob([Uint8Array.of(7)])});this.onstop()}
  };
  await a.$("record").onclick();a.$("record").click();await tick();
  assert.ok(stopped);
  assert.equal(a.run("trim(mine).length"),2);
  await a.$("playMine").onclick();
  assert.deepEqual(a.played,[7]);
  assert.equal(a.run("reference"),null);
  a.$("word").value="1";a.$("word").onchange();
  assert.equal(a.run("mine"),null);
  assert.equal(a.$("playMine").disabled,true);
  await tick();
  assert.equal(a.$("pinyin").textContent,"lái");
});

test("A late dictionary response cannot replace another word, reading or recording",async t=>{
  let finish;
  const a=fixture(t,words,async url=>{
    if(url.includes(encodeURIComponent("谁")))return new Promise(resolve=>finish=resolve);
    if(url.includes("/functions/"))return {ok:true,json:async()=>({pinyin:"lái",audio_path:"dictionary/lai.mp3"})};
    return audio(4);
  });
  a.$("word").value="1";a.$("word").onchange();await tick();
  finish({ok:true,json:async()=>({pinyin:"shéi"})});await tick();
  assert.equal(a.run("reference.value"),4);
  assert.equal(a.$("pinyin").textContent,"lái");
  assert.match(a.$("refStatus").textContent,/Saved recording ready/);
});

for(const failure of ["network","decode","wrong reading"]){
  test("Compare safely falls back after "+failure,async t=>{
    const a=fixture(t,words,async url=>{
      if(failure==="network")throw Error("offline");
      if(url.includes("/functions/"))return {ok:true,json:async()=>({
        pinyin:failure==="wrong reading"?"shuí":"shéi",audio_path:"dictionary/test.mp3"
      })};
      return audio(failure==="decode"?0:3);
    });
    await tick();
    assert.equal(a.run("reference"),null);
    assert.equal(a.$("pinyin").textContent,"shéi");
    assert.equal(a.$("playRef").disabled,false);
    a.$("playRef").click();assert.equal(a.spoken[0].text,"谁");
  });
}
