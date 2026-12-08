const {test}=require('node:test');const assert=require('node:assert/strict');const {JSDOM}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const fs=require('node:fs');const path=require('node:path');
const vm=require('node:vm');
const dir=path.join(__dirname,'..');const tick=()=>new Promise(r=>setTimeout(r,30));
function app(storage,openCapture=true,url="https://capture.test/"){
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g,'');
 const dom=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
 w.indexedDB=new IDBFactory();w.confirm=()=>true;w.prompt=()=>null;w.fetch=async()=>({ok:false});w.HTMLElement.prototype.scrollIntoView=()=>{};w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};
 if(storage)w.localStorage.setItem('mandarinAppV2',JSON.stringify(storage));
 const context=dom.getInternalVMContext();const run=code=>vm.runInContext(code,context);
 for(const file of ['capture-core.js','admin/core.js','shared-lessons.js','dictionary-submission.js','dictionary-settings.js'])run(fs.readFileSync(path.join(dir,file),'utf8'));
 run(html.match(/<script>([\s\S]*?)<\/script>/)[1]);run(fs.readFileSync(path.join(dir,'capture.js'),'utf8'));run(fs.readFileSync(path.join(dir,'palaces.js'),'utf8'));if(openCapture)run("select('capture')");
 run(`const testUUID=(group,index)=>'00000000-0000-4000-8000-'+group+String(index).padStart(11,'0');
 const testCatalog={lessons:courseLessons.map((lesson,index)=>({
  id:testUUID('1',index+1),title:lesson.title,sort_order:index+1,published_at:'2026-01-01T00:00:00Z',
  members:lesson.items.map((id,i)=>{const e=courseEntries[Number(id.slice(1))];const wordId=testUUID('2',Number(id.slice(1)));return {entry_id:wordId,position:i+1,word:{id:wordId,hanzi:e.simplified,pinyin:e.pinyin,meaning_en:e.meaning,entry_type:e.type}};})
 }))};
 setSharedCatalog(testCatalog); sharedFetchedAt=Date.now();`);
 return {dom,w,$:id=>w.document.getElementById(id),run};
}
const manual=(a,text)=>{a.$('capManual').click();a.$('capText').value=text;a.$('capText').dispatchEvent(new a.w.Event('input'));a.$('capConfirm').click();};

test('both lesson save paths queue vocabulary locally and Settings previews recovery without submitting', async ()=>{
 const a=app({entries:[],lessons:[{id:'private',title:'Private Lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}},false,'http://127.0.0.1:8765/');
 const requests=[];
 Object.defineProperty(a.w.navigator,'onLine',{configurable:true,value:false});
 a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
 a.w.fetch=async (url,options)=>{
  assert.equal(url,'/api/learner-dictionary-sync');
  const request=JSON.parse(options.body);requests.push(request);
  return Response.json({results:request.words.map(word=>({status:word.hanzi==='竹'?'existing':'missing',id:'00000000-0000-4000-8000-000000000002'})),historicalEnabled:false});
 };
 try{
  a.run("select('lessons');openLesson('private')");
  a.$('addWord').click();a.$('addWordQuery').value='竹';a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  a.$('addWordForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  assert.equal(a.run('db.lessons[0].items.length'),1);
  a.$('addLessonWords').click();
  manual(a,'讚頌。這是私人的。');a.run('captureSetSelection(0,2)');
  a.$('capPinyin').value='zàn sòng';a.$('capMeaning').value='to praise';a.$('capSave').click();await tick();
  a.run('captureSetSelection(3,9)');a.$('capKind').value='sentence';a.$('capSave').click();await tick();
  const saved=a.w.localStorage.getItem('mandarinAppV2');
  const state=JSON.parse(saved);
  assert.equal(state.lessons[0].items.length,3);
  assert.equal(state.dictionarySubmissions.length,2);
  assert.deepEqual(state.dictionarySubmissions.map(job=>job.mode),['new','new']);
  assert.equal(requests.length,0);
  a.$('appSettings').click();await a.$('scanDictionary').onclick();
  assert.deepEqual(requests.map(request=>request.mode),['scan']);
  assert.deepEqual(requests[0].words.map(word=>word.hanzi).sort(),['竹','讚頌']);
  assert.doesNotMatch(JSON.stringify(requests),/Private Lesson|私人的/);
  assert.match(a.$('dictionaryScanStatus').textContent,/2 checked · 1 kept local/u);
  assert.match(a.$('dictionaryScanResults').textContent,/Already in Supabase \(1\).*Missing vocabulary \(1\)/su);
  assert.equal(a.w.localStorage.getItem('mandarinAppV2'),saved);
 }finally{a.dom.window.close();}
});

test('rejected and merged vocabulary preserve history while showing only one active canonical SRS record',()=>{
 const central='00000000-0000-4000-8000-000000000030';
 const saved={entries:[
  {id:'canonical',simplified:'竹',pinyin:'zhú',entry_id:central,srsEligible:true},
  {id:'merged',simplified:'竹',pinyin:'zhu2',centralDictionaryId:central,srsEligible:true,dictionaryResolution:{status:'merged'}},
  {id:'rejected',simplified:'木',pinyin:'mù',srsEligible:true,dictionaryResolution:{status:'rejected',reason:'other',explanation:'Use a different word.'}},
 ],lessons:[{id:'mine',title:'My vocabulary',kind:'book',items:['canonical','merged','rejected']}],examples:[],
 palace:{pin:'rejected'},reviews:{canonical:{next:1},merged:{next:1},rejected:{next:1}}};
 const a=app(saved,false);
 try {
  assert.deepEqual(Array.from(a.run('dueIds()')),['canonical']);
  a.run("grade('merged',true);grade('rejected',true)");
  assert.equal(a.run('JSON.stringify(db.reviews)'),JSON.stringify(saved.reviews));
  assert.equal(a.run('JSON.stringify(db.palace)'),JSON.stringify(saved.palace));
  a.run("select('lessons');openLesson('mine')");
  a.$('startPractice').click();
  assert.deepEqual(Array.from(a.run('lessonPracticeOrder')),['canonical','merged']);
  assert.deepEqual(Array.from(a.run('db.lessons[0].items')),saved.lessons[0].items);
 } finally{a.dom.window.close()}
});

test('startup shows the real review landing for overdue words and leaves navigation available',()=>{
 const entries=[{id:'overdue',simplified:'学',pinyin:'xué'},{id:'future',simplified:'字',pinyin:'zì'},{id:'draft',simplified:'笔',srsEligible:false}];
 const a=app({entries,lessons:[],examples:[],palace:{},reviews:{overdue:{next:Date.now()-86400000},future:{next:Date.now()+86400000}}},false);
 try{
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Review');
  assert.equal(a.w.document.querySelector('.review-summary').textContent,'1 due today');
  assert.equal(a.w.document.querySelector('.calday.today .calcount').textContent,'1');
  assert.equal(a.w.document.querySelector('#app .glyph'),null);
  a.$('startReview').click();
  assert.equal(a.w.document.querySelector('.glyph').textContent,'学');
  a.w.document.querySelector('[data-tab="lessons"]').click();
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Lessons');
 }finally{a.dom.window.close()}
});

test('Review uses practice hints and navigation while grading the displayed due word',()=>{
 const entries=[
  {id:'one',simplified:'上',pinyin:'shàng',meaning:'up',pronunciationHint:'chang (tone falls)'},
  {id:'two',simplified:'二',pinyin:'èr'},
  {id:'three',simplified:'三',pinyin:'sān'}
 ];
 const a=app({entries,lessons:[],examples:[],palace:{},reviews:{}},false);
 const button=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 try{
  a.$('startReview').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  assert.deepEqual(Array.from(a.$('app').querySelectorAll('.tools button'),button=>button.textContent),[
   'English','Pinyin','Vocabulary Card','Hear','Record','Examples'
  ]);
  button('pinyin').click();
  assert.equal(a.$('cardReading').hidden,false);
  assert.equal(a.$('cardPinyin').textContent,'shàng');
  assert.equal(a.$('cardSoundHint').textContent,'chang (tone falls)');
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  assert.equal(button('pinyin').getAttribute('aria-expanded'),'true');
  button('pinyin').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(button('pinyin').getAttribute('aria-expanded'),'false');
  a.$('reviewNext').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.run('study'),'two');
  button('pinyin').click();
  assert.equal(a.$('cardSoundHint').textContent,'er');
  a.$('reviewPrevious').click();
  assert.equal(a.run('study'),'one');
  a.$('reviewPinyinPractice').click();
  assert.equal(a.$('cardPinyin').textContent,'shàng');
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardCharacter'));
  button('character').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  a.w.Math.random=()=>0;
  a.$('shuffleReview').click();
  assert.equal(a.run('study'),'two');
  assert.equal(a.$('cardCharacter').hidden,true);
  a.$('reviewNext').click();
  assert.equal(a.run('study'),'three');
  button('good').click();
  assert.ok(a.run('db.reviews.three.next>Date.now()'));
  assert.equal(a.run('db.reviews.one'),undefined);
  assert.match(a.$('app').querySelector('.lesson-progress').textContent,/1 of 3 reviewed/);
  assert.equal(a.run('study'),'one');
  assert.equal(a.$('cardCharacter').hidden,true);
  button('again').click();
  button('good').click();
  assert.match(a.$('app').textContent,/caught up/);
  assert.match(a.$('app').querySelector('.lesson-progress').textContent,/3 of 3 reviewed/);
  a.$('reviewBack').click();
  assert.ok(a.$('dueCalendar'));
 }finally{a.dom.window.close()}
});

test('shared lesson audio resolves full and relative public bucket paths and rejects other storage',()=>{
 const {audioUrl}=require('../shared-lessons.js');
 const base='https://project.supabase.co', prefix=base+'/storage/v1/object/public/man_audio/';
 assert.equal(audioUrl('dictionary/voice clip.ogg',base),prefix+'dictionary/voice%20clip.ogg');
 assert.equal(audioUrl(prefix+'dictionary/voice%20clip.ogg',base),prefix+'dictionary/voice%20clip.ogg');
 for(const path of ['https://example.com/voice.ogg',prefix+'file%2Fclip.ogg',prefix+'clip.ogg?query=yes',
  base+'/storage/v1/object/authenticated/man_audio/voice.ogg','../other/voice.ogg',null]) assert.equal(audioUrl(path,base),null);
});

test('shared catalog sync preserves old backup progress and resumes after membership edits',async()=>{
 const state={entries:[{id:'s0',simplified:'一',pinyin:'yī',meaning:'one',type:'character',source:'course',srsEligible:true,pronunciationHint:'custom'}],
  lessons:[{id:'mine',kind:'book',title:'Private',items:['s0']}],examples:[{entryId:'s0',surface:'一个',meaning:'one item'}],
  palace:{kept:['s0']},reviews:{s0:{next:9999999999999,strength:3,streak:4,fsrs:{due:'keep'}}},
  lessonPractice:{s0:{passes:2,failures:1}}};
 const a=app(state,false);
 const runtime=()=>JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 const catalog=JSON.parse(a.run('JSON.stringify({lessons:testCatalog.lessons.slice(0,1)})'));
 const first=catalog.lessons[0], firstIds=first.members.map(row=>row.entry_id);
 try{
  a.w.fetch=async()=>({ok:true,json:async()=>catalog});
  a.run("select('lessons','included')");
  await a.run('refreshSharedLessons(true)');
  assert.deepEqual(runtime(),state);
  assert.equal(a.w.document.querySelector('[data-lesson]').dataset.lesson,first.id);
  a.w.document.querySelector('[data-lesson]').click();
  a.$('startPractice').click();
  a.$('lessonPinyinPractice').click();
  a.w.document.querySelector('[data-act="lessonAgain"]').click();
  assert.deepEqual(runtime().reviews,state.reviews);
  assert.deepEqual(runtime().lessons,state.lessons);
  assert.deepEqual(runtime().examples,state.examples);
  assert.deepEqual(runtime().palace,state.palace);
  assert.equal(runtime().entries[0].pronunciationHint,'custom');
  assert.equal(runtime().lessonPractice.s0.failures,2);
  assert.equal(runtime().sharedLessonSessions[first.id].order.at(-1),firstIds[0]);
  a.$('backLessons').click();
  const cache=a.w.localStorage.getItem('mandarinPublishedLessonCatalogV1');
  a.w.fetch=async()=>({ok:false});
  await a.run('refreshSharedLessons(true)');
  assert.equal(a.w.localStorage.getItem('mandarinPublishedLessonCatalogV1'),cache);
  assert.match(a.$('app').textContent,/Showing the last loaded catalog/);
  first.members=first.members.filter(row=>row.entry_id!==firstIds[1]);
  first.members.push({...first.members[0],entry_id:'00000000-0000-4000-8000-300000000001',position:11,
   word:{id:'00000000-0000-4000-8000-300000000001',hanzi:'手机',pinyin:'shǒujī',meaning_en:'mobile phone',entry_type:'expression'}});
  a.w.fetch=async()=>({ok:true,json:async()=>catalog});
  await a.run('refreshSharedLessons(true)');
  a.w.document.querySelector('[data-lesson]').click();
  a.$('startPractice').click();
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  const session=runtime().sharedLessonSessions[first.id];
  assert(!session.order.includes(firstIds[1]));
  assert(session.order.includes(first.members.at(-1).entry_id));
  assert.equal(runtime().lessonPractice[first.members.at(-1).entry_id],undefined);
  const checkpoint=runtime();
  a.$('backLessons').click();
  a.w.fetch=async()=>({ok:true,json:async()=>({lessons:[]})});
  await a.run('refreshSharedLessons(true)');
  assert.match(a.$('app').textContent,/No published included lessons/);
  assert.doesNotMatch(a.$('app').textContent,/Could not refresh/);
  a.run("select('capture')");
  for(const database of [state,checkpoint]){
   const file=JSON.stringify({format:'myCello-backup',version:1,database});
   await a.run(`captureImport({text:async()=>${JSON.stringify(file)}})`);
   assert.deepEqual(runtime(),database);
  }
 }finally{a.dom.window.close()}
});

test('a preexisting personal library cannot hide or reorder the included course',()=>{
 const state={entries:[{id:'existing-one',simplified:'一',pinyin:'yī',srsEligible:false}],lessons:[{id:'personal',title:'Saved notes',kind:'book',items:['existing-one']}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Lessons');
  assert.equal(a.$('myLessons').getAttribute('aria-pressed'),'true');
  assert.equal(a.w.document.querySelector('[data-lesson]').dataset.lesson,'personal');
  a.$('includedLessons').click();
  const lessonIds=Array.from(a.w.document.querySelectorAll('[data-lesson]'),button=>button.dataset.lesson);
  assert.equal(lessonIds.length,Math.ceil(a.run('SEED.length')/10));
  const originalOrder=JSON.parse(a.run('JSON.stringify(SEED.map(item=>item[0]))'));
  const displayed=[];
  for(const id of lessonIds){
   a.w.document.querySelector(`[data-lesson="${id}"]`).click();
   assert.ok(a.$('startPractice'));
   assert.equal(a.$('app').querySelector('.glyph'),null);
   displayed.push(...Array.from(a.w.document.querySelectorAll('.lesson-word-list li strong'),item=>item.textContent));
   assert.equal(a.w.document.querySelector('.lesson-progress span').textContent,`0 of ${a.w.document.querySelectorAll('.lesson-word-list li').length} words in SRS`);
   a.$('backLessons').click();
  }
  assert.deepEqual(displayed,originalOrder);
  assert.deepEqual(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')),state);
 }finally{a.dom.window.close()}
});

test('Lessons always opens the landing from Quiz and practice, while Back keeps the originating list',()=>{
 const state={entries:[{id:'one',simplified:'一',pinyin:'yī',srsEligible:false}],lessons:[{id:'personal',title:'Saved lesson',kind:'book',items:['one']}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 const go=tab=>a.w.document.querySelector(`nav [data-tab="${tab}"]`).click();
 const assertLanding=()=>{
  assert.equal(a.$('title').textContent,'Lessons');
  assert.equal(a.$('myLessons').getAttribute('aria-pressed'),'true');
  assert.ok(a.$('includedLessons'));
  assert.ok(a.$('newLesson'));
  assert.equal(a.$('app').querySelector('[data-mode], [data-choice], .glyph'),null);
 };
 try{
  assertLanding();
  go('quiz');
  assert.ok(a.$('app').querySelector('[data-choice]'));
  go('lessons');
  assertLanding();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('backLessons').click();
  assertLanding();
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('app').querySelector('.glyph').textContent,'一');
  a.$('backLessons').click();
  assert.equal(a.$('includedLessons').getAttribute('aria-pressed'),'true');
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  go('lessons');
  assertLanding();
 }finally{a.dom.window.close()}
});

for(const pinyinMode of [false,true]) test(`lesson Again defers failed words in ${pinyinMode?'Pinyin':'Hanzi'} practice`,()=>{
 const entries=[
  {id:'one',simplified:'一',pinyin:'yī',meaning:'one',srsEligible:false,practicePasses:2},
  {id:'two',simplified:'二',pinyin:'èr',meaning:'two',srsEligible:false},
  {id:'three',simplified:'三',pinyin:'sān',meaning:'three',srsEligible:false}
 ];
 const lesson={id:'personal',title:'Saved lesson',kind:'book',items:['one','two','three','one']};
 const state={entries,lessons:[lesson],examples:[{entryId:'one',surface:'一个',meaning:'one item'}],palace:{},reviews:{},lessonPractice:{one:{passes:2}}};
 const a=app(state,false);
 const action=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 const word=()=>a.$('app').querySelector('.glyph')?.textContent;
 const reveal=pinyinMode?'character':'pinyin';
 const answer=pinyinMode?'cardCharacter':'cardReading';
 const saved=()=>JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 try{
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('startPractice').click();
  if(pinyinMode) a.$('lessonPinyinPractice').click();
  action('english').click();
  action(reveal).click();
  action('examples').click();
  assert.equal(a.$(answer).hidden,false);
  assert.match(a.$('hint').textContent,/one item/);
  action('lessonAgain').click();
  assert.equal(word(),'二');
  assert.equal(a.$(answer).hidden,true);
  assert.equal(action(reveal).getAttribute('aria-expanded'),'false');
  assert.equal(a.$('englishAnswer').classList.contains('hidden'),true);
  assert.equal(a.$('hint').textContent,'');
  assert.deepEqual(saved().lessonPractice.one,{passes:0,failures:1});
  assert.equal(saved().entries[0].srsEligible,false);
  assert.deepEqual(saved().reviews,{});
  assert.deepEqual(saved().lessons,[lesson]);
  action('lessonAgain').click();
  assert.equal(word(),'三');
  action('next').click();
  assert.equal(word(),'一');
  action('next').click();
  assert.equal(word(),'二');
  action('lessonAgain').click();
  assert.match(a.$('app').textContent,/Lesson finished/);
  assert.deepEqual(saved().lessonPractice.two,{passes:0,failures:2});
  const reopened=app(saved(),false);
  try{
   reopened.w.document.querySelector('[data-lesson="personal"]').click();
   reopened.$('startPractice').click();
   reopened.$('lessonNext').click();
   assert.equal(reopened.$('app').querySelector('.glyph').textContent,'二');
   assert.deepEqual(JSON.parse(reopened.w.localStorage.getItem('mandarinAppV2')).lessonPractice.two,{passes:0,failures:2});
  }finally{reopened.dom.window.close()}
 }finally{a.dom.window.close()}
});

test('lesson Shuffle changes practice order without reordering saved words or grading a different card',()=>{
 const entries=[
  {id:'one',simplified:'一',pinyin:'yī',srsEligible:false},
  {id:'two',simplified:'二',pinyin:'èr',srsEligible:false},
  {id:'three',simplified:'三',pinyin:'sān',srsEligible:false}
 ];
 const state={entries,lessons:[
  {id:'personal',title:'Saved lesson',kind:'book',items:['one','two','three']},
  {id:'single',title:'One word lesson',kind:'book',items:['one']}
 ],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 const word=()=>a.$('app').querySelector('.glyph')?.textContent;
 const position=()=>a.$('lessonNext').previousElementSibling.textContent;
 try{
  const personal=a.w.document.querySelector('[data-lesson="personal"]');
  personal.click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.w.Math.random=()=>0;
  a.$('shuffleLesson').click();
  assert.equal(word(),'二');
  assert.equal(position(),'1 of 3');
  a.$('lessonNext').click();
  assert.equal(word(),'三');
  a.$('lessonPrevious').click();
  assert.equal(word(),'二');
  a.$('app').querySelector('[data-act="next"]').click();
  assert.equal(word(),'三');
  a.$('lessonNext').click();
  assert.equal(word(),'一');
  a.$('app').querySelector('[data-act="next"]').click();
  assert.match(a.$('app').textContent,/Lesson finished/);
  a.$('shuffleLesson').click();
  assert.equal(position(),'1 of 3');
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.lessons,state.lessons);
  assert.equal(saved.lessonPractice.two.passes,1);
  a.$('backLessons').click();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.$('backLessons').click();
  a.w.document.querySelector('[data-lesson="single"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('shuffleLesson').disabled,true);
  a.$('backLessons').click();
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.$('shuffleLesson').click();
  assert.notEqual(word(),'一');
  assert.equal(position(),'1 of 10');
 }finally{a.dom.window.close()}
});

test('lesson practice hides the answer until its hint and keeps the mode when moving cards',()=>{
 const a=app(undefined,false);
 const action=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 try{
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('app').querySelector('.glyph').textContent,'一');
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  assert.deepEqual(Array.from(a.$('app').querySelectorAll('.tools button'),button=>button.textContent),[
   'English','Pinyin','Vocabulary Card','Hear','Record','Examples'
  ]);
  action('pinyin').click();
  assert.equal(a.$('cardReading').hidden,false);
  assert.equal(a.$('cardPinyin').textContent,'yī');
  a.$('lessonNext').click();
  assert.equal(a.$('cardReading').hidden,true);
  a.$('lessonPinyinPractice').click();
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  assert.equal(a.$('cardReading'),null);
  assert.equal(a.$('cardPinyin').textContent,'èr');
  assert.equal(a.$('cardCharacter').hidden,true);
  action('character').click();
  assert.equal(a.$('cardCharacter').hidden,false);
  a.$('lessonPrevious').click();
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('cardPinyin').textContent,'yī');
  a.$('shuffleLesson').click();
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  a.$('lessonPinyinPractice').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardCharacter'),null);
 }finally{a.dom.window.close()}
});

test('verified legacy card images open as vocabulary cards without rewriting palace data',async()=>{
 const a=app(undefined,false,"http://localhost:8080/mandarin/");
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const matches=a.run('Object.entries(legacyVocabularyCards).filter(([hanzi,[reading]])=>courseEntries.some(e=>e.simplified===hanzi&&e.pinyin===reading)).length');
  assert.equal(matches,30);
  const urls=[];
  a.w.fetch=async url=>{urls.push(url);return url.startsWith('/api/learner-card?')?{status:204}:{ok:true,blob:async()=>new a.w.Blob(['card'],{type:'image/png'})}};
  a.run('db.palace.s48={url:"room.png",pins:[{x:0.2,y:0.7}]}');
  const before=a.run('JSON.stringify(db.palace)');
  await a.run('openVocabularyCard(entry("s48"))');
  assert.match(urls[0],/^\/api\/learner-card\?/);
  assert.match(urls[1],/\/mandarin-assets\/study_xue\.png$/);
  assert.equal(a.$('memoryAidTitle').textContent,'Vocabulary Card · 学');
  assert.equal(a.run('JSON.stringify(db.palace)'),before);
 }finally{a.dom.window.close()}
});

test('a failed card lookup offers an error and a confirmed absence offers creation',async()=>{
 const a=app(undefined,false,"http://localhost:8080/mandarin/");
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.fetch=async()=>({status:403,ok:false});
  await a.run('openVocabularyCard(entry("s10"))');
  assert.match(a.$('memoryAidStatus').textContent,/Could not check/);
  assert.equal(a.$('palacePromptDlg').open,false);
  a.w.fetch=async url=>String(url).endsWith('/docs/design/vocabulary_card_image_prompt.md')
    ? {ok:true,text:async()=>fs.readFileSync(path.join(dir,'docs/design/vocabulary_card_image_prompt.md'),'utf8')}
    : {status:204,ok:true};
  await a.run('openVocabularyCard(entry("s10"))');
  assert.equal(a.$('memoryAidDlg').open,false);
  assert.equal(a.$('palacePromptDlg').open,true);
  assert.equal(a.$('palacePromptWord').textContent,'山');
  assert.match(a.$('palacePromptText').value,/Generate ONE finished, standalone illustrated vocabulary-card image/);
  assert.match(a.$('palacePromptText').value,/Simplified Hanzi: 山/);
  assert.doesNotMatch(a.$('palacePromptText').value,/\{\{\w+\}\}/);
  assert.equal(a.$('palacePromptCopy').disabled,false);
 }finally{a.dom.window.close()}
});
test('hosted vocabulary cards look up approved shared Supabase images and report missing cards',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const requests=[];
  a.w.fetch=async (url,options)=>{
   requests.push({url:new URL(url),options});
   if(url.endsWith('/docs/design/vocabulary_card_image_prompt.md'))return {ok:true,text:async()=>fs.readFileSync(path.join(dir,'docs/design/vocabulary_card_image_prompt.md'),'utf8')};
   if(url.includes('/rest/v1/')){
    const character=requests.at(-1).url.searchParams.get('subject_text');
    return {ok:true,json:async()=>character==='eq.学'?[{
     subject_type:'character',pinyin:'xue2',sense:null,storage_bucket:'mandarin-assets',
     vocabulary_card_path:'study_xue.png'
    }]:[]};
   }
   return {ok:true,blob:async()=>new a.w.Blob(['card'],{type:'image/png'})};
  };
  await a.run('openVocabularyCard(entry("s48"))');
  assert.equal(requests[0].url.pathname,'/rest/v1/vocabulary_cards');
  assert.equal(requests[0].url.searchParams.get('is_shared'),'eq.true');
  assert.equal(requests[0].url.searchParams.get('review_status'),'eq.approved');
  assert.equal(requests[1].url.pathname,'/storage/v1/object/authenticated/mandarin-assets/study_xue.png');
  assert.equal(requests[1].options.cache,'no-store');
  a.$('memoryAidImg').dispatchEvent(new a.w.Event('load'));
  assert.equal(a.$('memoryAidImg').classList.contains('hidden'),false);
  await a.run('openVocabularyCard(entry("s10"))');
  assert.match(a.$('memoryAidStatus').textContent,/No approved, shared.*山/);
  assert.equal(requests.length,3);
  assert.equal(a.$('memoryAidImg').classList.contains('hidden'),true);
  a.$('memoryAidNote').querySelector('button').click();
  assert.equal(a.$('palacePromptWord').textContent,'山');
  await tick();
  assert.match(a.$('palacePromptText').value,/Simplified Hanzi: 山/);
  assert.equal(a.$('palacePromptCopy').disabled,false);
  assert.equal(requests[3].url.pathname,'/docs/design/vocabulary_card_image_prompt.md');

  Object.defineProperty(a.w.navigator,'onLine',{value:false});
  await a.run('openVocabularyCard(entry("s48"))');
  assert.match(a.$('memoryAidStatus').textContent,/Connect to Wi-Fi/);
  assert.equal(requests.length,4);
 }finally{a.dom.window.close()}
});

test('manual correction → confirmation → existing entry → save → reload preserves source and prevents duplicates',async()=>{
 const a=app();manual(a,'她今天非常高兴。');assert.equal(a.$('capSave').disabled,true);a.run('captureSetSelection(0,1)');assert.equal(a.$('capExisting').selectedOptions[0].textContent.includes('她'),true);a.$('capTranslation').value='She is very happy today.';a.$('capNote').value='Book page 3';a.$('capSave').click();await tick();a.$('capSave').click();await tick();
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));assert.equal(saved.entries.filter(e=>e.simplified==='她').length,1);assert.equal(saved.examples.filter(e=>e.surface==='她今天非常高兴。').length,1);assert.equal(saved.examples.find(e=>e.surface==='她今天非常高兴。').note,'Book page 3');assert.equal(saved.entries.find(e=>e.simplified==='她').meaning,'she; her');
 const b=app(saved);assert.equal(b.run('db.examples.some(e=>e.surface==="她今天非常高兴。")'),true);a.dom.window.close();b.dom.window.close();
});
test('new expression stays out of Today SRS until third lesson practice pass',async()=>{const a=app();manual(a,'她今天非常高兴。');a.run('captureSetSelection(3,5)');a.$('capLesson').value='L1';a.$('capSave').click();await tick();const id=a.run('db.entries.find(e=>e.simplified==="非常").id');assert.equal(a.run(`dueIds().includes('${id}')`),false);a.run(`CaptureCore.practice(db,'${id}',true);CaptureCore.practice(db,'${id}',true)`);assert.equal(a.run(`dueIds().includes('${id}')`),false);a.run(`CaptureCore.practice(db,'${id}',true)`);assert.equal(a.run(`db.entries.find(e=>e.id==='${id}').srsEligible`),true);a.dom.window.close();});
test('Add Word searches both dictionaries by pinyin and English and links the chosen entry once',()=>{
 const state={entries:[{id:'bank',simplified:'行',pinyin:'háng',meaning:'line'},{id:'walk',simplified:'行',pinyin:'xíng',meaning:'walk'}],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const search=query=>{
   a.$('addWordQuery').value=query;
   a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
   return Array.from(a.$('addWordChoices').querySelectorAll('label'),label=>label.textContent);
  };
  a.w.document.querySelector('nav [data-tab="lessons"]').click();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('addWord').click();
  assert.match(search('xing2')[0],/行xíng · walk/);
  assert.ok(search('xíng').every(label=>!label.includes('háng')));
  assert.ok(search('shan').some(label=>label.includes('山')));
  assert.match(search('walk')[0],/行xíng · walk/);
  a.$('addWordChoices').querySelector('[value="walk"]').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  const homographs=search('行');
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.ok(homographs.some(label=>label.includes('háng')));
  assert.ok(homographs.some(label=>label.includes('xíng')));
  a.$('addWordChoices').querySelector('[value="walk"]').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.deepEqual(search('zzqyy'),[]);
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.match(a.$('addWordStatus').textContent,/No dictionary matches/);
  const results=search('mountain');
  assert.match(results[0],/山shān · mountain/);
  a.$('addWordChoices').querySelector('input').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.match(search('Gao1 xing4')[0],/高兴gāoxìng · happy/);
  assert.match(search('Happy')[0],/高兴gāoxìng · happy/);
  a.$('addWordSubmit').click();
  assert.equal(a.run("byText('高兴').sound"),'gaoxing');

  a.$('addWord').click();
  assert.match(search('tomorrow')[0],/明天míngtiān · tomorrow/);
  assert.equal(a.$('addWordSubmit').disabled,false);
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.deepEqual(search('蟹'),[]);
  a.$('addWordPinyin').value='xiè';
  a.$('addWordMeaning').value='crab';
  a.$('addWordSubmit').click();

  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const mountain=saved.entries.find(word=>word.simplified==='山');
  const crab=saved.entries.find(word=>word.simplified==='蟹');
  assert.deepEqual(saved.lessons[0].items,['walk',mountain.id,'lookup-gaoxing','lookup-mingtian',crab.id]);
  assert.equal(mountain.srsEligible,false);
  assert.equal(crab.pinyin,'xiè');
  assert.deepEqual(saved.examples,[]);
  assert.ok(a.$('startPractice'));
  assert.ok(a.$('addLessonWords'));
  assert.match(a.$('app').textContent,/Words in this lesson \(5\)/);
 }finally{a.dom.window.close()}
});

test('unmatched numbered pinyin can be added manually to a lesson and queued for review',()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false,'http://127.0.0.1:8765/');
 try{
  Object.defineProperty(a.w.navigator,'onLine',{value:false});
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  let lookup;
  a.w.Worker=class {postMessage(message){lookup={worker:this,request:message.request}}};
  a.run("select('lessons');openLesson('personal')");
  a.$('addWord').click();
  a.$('addWordQuery').value='zhi3san3';
  a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  a.run('clearTimeout(addWordTimer);searchFullLessonDictionary("zhi3san3",addWordRequest)');
  lookup.worker.onmessage({data:{request:lookup.request,words:[]}});
  assert.match(a.$('addWordStatus').textContent,/No dictionary matches/);
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.equal(a.$('addWordManual').classList.contains('hidden'),false);
  a.$('addWordManual').click();
  lookup.worker.onmessage({data:{request:lookup.request,unavailable:true}});
  assert.equal(a.$('addWordSearchFields').classList.contains('hidden'),true);
  assert.equal(a.w.document.activeElement,a.$('addWordHanzi'));
  assert.equal(a.$('addWordPinyin').value,'zhǐsǎn');
  assert.equal(a.$('addWordSubmit').disabled,true);
  a.$('addWordHanzi').value='纸伞';
  a.$('addWordHanzi').dispatchEvent(new a.w.Event('input'));
  a.$('addWordMeaning').value='paper umbrella';
  a.$('addWordSubmit').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const entry=saved.entries.find(word=>word.simplified==='纸伞');
  assert.equal(entry.pinyin,'zhǐsǎn');
  assert.equal(entry.meaning,'paper umbrella');
  assert.deepEqual(saved.lessons[0].items,[entry.id]);
  assert.equal(saved.dictionarySubmissions[0].localId,entry.id);
  assert.equal(saved.dictionarySubmissions[0].mode,'new');
 }finally{a.dom.window.close();}
});

test('Add Word uses the full dictionary to fill missing Hanzi, pinyin and meaning',async()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const testDictionary=[
   '# CC-CEDICT',
   '下課 下课 [xia4 ke4] /to finish class/to get out of class/',
   '俠客 侠客 [xia2 ke4] /knight-errant/',
   '下班 下班 [xia4 ban1] /to finish work/',
   '餃子 饺子 [jiao3 zi5] /dumpling/',
   '個人 个人 [ge4 ren2] /individual/personal/',
   '各人 各人 [ge4 ren2] /each person/',
   '沒有 没有 [mei2 you3] /haven’t/doesn’t exist/to not have/',
   '哪兒 哪儿 [na3 r5] /where?/wherever/anywhere/'
  ].join('\n');
  let searchFinished;
  a.w.Worker=class {
   constructor(){
    this.scope={postMessage:data=>this.onmessage({data})};
    vm.runInNewContext(fs.readFileSync(path.join(dir,'lesson-dictionary-worker.js'),'utf8'),{
     self:this.scope,AbortSignal,fetch:async()=>({ok:true,text:async()=>testDictionary})
    });
   }
   postMessage(data){searchFinished=this.scope.onmessage({data});}
  };
  a.w.document.querySelector('[data-lesson="personal"]').click();
  const search=async query=>{
   a.$('addWord').click();
   a.$('addWordQuery').value=query;
   a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
   assert.match(a.$('addWordStatus').textContent,/Searching/);
   a.run('clearTimeout(addWordTimer);searchFullLessonDictionary(document.getElementById("addWordQuery").value,addWordRequest)');
   await searchFinished;
  };
  await search('xia2 ke2');
  assert.match(a.$('addWordStatus').textContent,/No exact tone match/);
  assert.equal(a.$('addWordSubmit').disabled,true);
  a.$('addWordChoices').querySelector('[value="cedict:下課:下课:xia4ke4"]').click();
  assert.ok(a.$('addWordNeutralOption').classList.contains('hidden'));
  a.$('addWordSubmit').click();

  await search('下班');
  assert.match(a.$('addWordChoices').textContent,/下班xiàbān · to finish work/);
  a.$('addWordSubmit').click();

  await search('dumpling');
  assert.match(a.$('addWordChoices').textContent,/饺子jiǎozi · dumpling/);
  a.$('addWordSubmit').click();

  await search('ge5 ren2');
  assert.match(a.$('addWordStatus').textContent,/No exact tone match/);
  a.$('addWordChoices').querySelector('[value="cedict:個人:个人:ge4ren2"]').click();
  assert.equal(a.$('addWordNeutralReading').textContent,'ge rén');
  assert.ok(!a.$('addWordNeutralOption').classList.contains('hidden'));
  a.$('addWordNeutral').click();
  a.$('addWordSubmit').click();
  assert.match(a.$('app').textContent,/个人 ge rén/);

  await search('méi yǒu');
  assert.match(a.$('addWordChoices').textContent,/没有méiyǒu · haven’t/);
  a.$('addWordSubmit').click();

  await search('nǎ er');
  assert.match(a.$('addWordChoices').textContent,/哪儿nǎr · where/);
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  a.$('addWordQuery').value='nǎr';
  a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  assert.match(a.$('addWordChoices').textContent,/哪儿nǎr · where/);
  a.$('addWordCancel').click();

  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.entries.map(({simplified,pinyin})=>[simplified,pinyin]),[
   ['下课','xiàkè'],['下班','xiàbān'],['饺子','jiǎozi'],['个人','gèrén'],['没有','méiyǒu'],['哪儿','nǎr']
  ]);
  assert.equal(saved.lessons[0].items.length,6);
  const noHave=saved.entries.find(item=>item.simplified==='没有');
  assert.equal(noHave.srsEligible,false);
  assert.equal(noHave.dictionaryReview,'pending');
  assert.equal(saved.reviews[noHave.id],undefined);
  assert.equal(saved.lessons[0].pinyinByWord['cedict:個人:个人:ge4ren2'],'ge rén');
  a.$('startPractice').click();
  for(let i=0;i<3;i++)a.$('lessonNext').click();
  assert.equal(a.w.document.querySelector('.py').textContent,'ge rén');
  a.w.document.querySelector('nav [data-tab="library"]').click();
  a.$('dictPending').click();
  assert.match(a.$('app').textContent,/没有/);
 }finally{a.dom.window.close()}
});

test('lesson Capture keeps its destination through camera reset and reopening a saved draft',async()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]},{id:'other',title:'Other lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('addLessonWords').click();
  a.$('capOpen').click();
  assert.equal(a.$('capLesson').value,'personal');
  a.w.previousDraft={text:'山',verified:true,selection:{start:0,end:1,text:'山'},form:{capLesson:'other'}};
  await a.run('captureResume=previousDraft;captureRestore()');
  assert.equal(a.$('capLesson').value,'personal');
  await a.run('captureSave()');
  assert.match(a.$('capStatus').textContent,/saved to lesson: My lesson/);
  a.$('capBackToLesson').click();
  assert.equal(a.$('title').textContent,'My lesson');
  assert.match(a.$('app').textContent,/Words in this lesson \(1\)/);
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.lessons[1].items.length,0);
 }finally{a.dom.window.close()}
});

test('editing verified text disables save and stores corrected draft',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(0,1)');a.$('capText').value='她今天很好';a.$('capText').dispatchEvent(new a.w.Event('input'));assert.equal(a.$('capSave').disabled,true);await a.run('capturePersistDraft()');const draft=await a.run("captureDraftStore('get')");assert.equal(draft.text,'她今天很好');assert.equal(draft.verified,false);a.dom.window.close();});
test('storage quota failure does not publish a partial vocabulary transaction or claim success',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.w.Storage.prototype.setItem=function(){throw new a.w.DOMException('Full','QuotaExceededError');};a.$('capSave').click();await tick();assert.equal(a.run('db.entries.some(e=>e.simplified==="非常")'),false);assert.match(a.$('capStatus').textContent,/Not saved/);assert.equal(a.$('capText').value,'她今天非常');a.dom.window.close();});
test('second-tab changes are detected before vocabulary save',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.w.localStorage.setItem('mandarinAppV2','{"otherTab":true}');a.$('capSave').click();await tick();assert.match(a.$('capStatus').textContent,/another tab/);assert.equal(a.w.localStorage.getItem('mandarinAppV2'),'{"otherTab":true}');a.dom.window.close();});
test('camera permission resolving after leaving stops every track',async()=>{const a=app();let resolve;let stopped=0;a.w.navigator.mediaDevices={getUserMedia:()=>new Promise(r=>resolve=r)};a.$('capOpen').click();a.run("select('library')");resolve({getTracks:()=>[{stop:()=>stopped++}]});await tick();assert.equal(stopped,1);a.dom.window.close();});
test('diagnostics and displayed crop are the same blob submitted to OCR; raw lines preserved',async()=>{const a=app();let received;const blob=new a.w.Blob(['real-crop'],{type:'image/png'});a.w.testCrop=blob;a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async b=>{received=b;return {data:{text:'她今天非常。\n人人都好。',confidence:90,lines:[]}};},terminate:async()=>{}})};
 await a.run('captureRecognize()');assert.equal(received,blob);assert.equal(a.$('capText').value,'她今天非常。\n人人都好。');assert.equal(a.$('capSave').disabled,true);assert.match(a.run('captureDiagnostic.raw'),/人人/);a.dom.window.close();});
test('late OCR after cancel cannot replace manually corrected text',async()=>{const a=app();let finish;a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:()=>new Promise(r=>finish=r),terminate:async()=>{}})};const promise=a.run('captureRecognize()');await tick();a.$('capCancel').click();manual(a,'她今天很好');finish({data:{text:'错误',confidence:90}});await promise;assert.equal(a.$('capText').value,'她今天很好');a.dom.window.close();});
test('OCR engine error clears prior output and never falls back to sample characters',async()=>{const a=app();manual(a,'她今天非常');a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>{throw Error('model download unavailable');}};await a.run('captureRecognize()');assert.equal(a.$('capText').value,'');assert.match(a.$('capStatus').textContent,/Recognition failed/);assert.equal(a.$('capSave').disabled,true);a.dom.window.close();});
test('crop preview draws only selected source pixels and exposes that exact blob to recognition',async()=>{const a=app();let draw;const crop=new a.w.Blob(['selected-pixels'],{type:'image/png'});Object.defineProperty(a.$('capPhoto'),'naturalWidth',{value:3000});Object.defineProperty(a.$('capPhoto'),'naturalHeight',{value:2000});a.$('capOptimize').checked=false;a.w.HTMLCanvasElement.prototype.getContext=()=>({drawImage:(...args)=>{draw=args;}});a.w.HTMLCanvasElement.prototype.toBlob=function(fn){fn(crop);};a.run('captureCrop={x:.25,y:.5,w:.5,h:.25}');await a.run('capturePreviewCrop()');assert.deepEqual(draw.slice(1),[750,1000,1500,500,0,0,1500,500]);assert.equal(a.run('captureCropBlob'),crop);assert.match(a.$('capCropPreview').src,/blob:test/);a.dom.window.close();});
test('restoring a draft retains manual pinyin, translation and selected expression',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.$('capPinyin').value='fēicháng';a.$('capMeaning').value='very';a.$('capTranslation').value='She is very…';await a.run('capturePersistDraft()');const draft=await a.run("captureDraftStore('get')");a.w.savedDraft=draft;a.run('captureResume=savedDraft;captureSession.clear();captureForm={};captureRestore()');assert.equal(a.$('capPinyin').value,'fēicháng');assert.equal(a.$('capMeaning').value,'very');assert.equal(a.$('capTranslation').value,'She is very…');assert.equal(a.run('captureSelection.text'),'非常');a.dom.window.close();});
test('captured source text is rendered as text, never as injected HTML',async()=>{const a=app();manual(a,'她<script>alert(1)</script>');a.run('captureSetSelection(0,captureSession.text.length)');a.$('capKind').value='sentence';a.$('capSave').click();await tick();a.run("select('library')");assert.equal(a.w.document.querySelectorAll('#app script').length,0);assert.match(a.$('app').textContent,/<script>/);a.dom.window.close();});
test('changing the crop preserves corrected text as an unverified draft',()=>{const a=app();manual(a,'她今天很好');a.run('captureChangeCrop({x:.1,y:.1,w:.8,h:.8})');assert.equal(a.$('capText').value,'她今天很好');assert.equal(a.run('captureSession.verified'),false);assert.match(a.$('capStatus').textContent,/kept as a draft/);a.dom.window.close();});

test('opening camera clears previous capture, form, selection and recovery draft without changing vocabulary',async()=>{
 const a=app();manual(a,'她今天非常');a.run('captureSetSelection(0,1)');a.$('capSource').value='Old book';a.$('capPinyinCorrect').value='wu';a.run('captureOfferPinyin();capturePhoto=new Blob(["old-photo"]);captureCropBlob=new Blob(["old-crop"]);capturePhotoURL="blob:old-photo";captureCropURL="blob:old-crop"');
 await a.run('capturePersistDraft()');const before=a.run('JSON.stringify(db)');
 let resolve;a.w.navigator.mediaDevices={getUserMedia:()=>new Promise(r=>resolve=r)};a.$('capOpen').click();
 for(const id of ['capCropPanel','capReview','capSavePanel','capRecover'])assert.equal(a.$(id).classList.contains('hidden'),true,id);
 for(const id of ['capText','capPinyinCorrect','capSource','capPinyin','capMeaning'])assert.equal(a.$(id).value,'',id);
 assert.equal(a.$('capPinyinChoices').children.length,0);assert.equal(a.$('capPhoto').hasAttribute('src'),false);
 assert.equal(a.run('capturePhoto'),null);assert.equal(a.run('captureCropBlob'),null);assert.equal(a.run('captureSelection'),null);assert.equal(a.$('capSave').disabled,true);
 await a.run('captureDraftWrites');assert.equal(await a.run("captureDraftStore('get')"),undefined);assert.equal(a.run('JSON.stringify(db)'),before);
 a.run("select('library')");resolve({getTracks:()=>[{stop(){}}]});await tick();a.dom.window.close();
});
test('new photo shows crop step while review remains hidden until recognition',async()=>{
 const a=app();manual(a,'她今天非常');a.w.photo=new a.w.Blob(['new-photo']);await a.run('captureAcceptPhoto(photo)');
 assert.equal(a.$('capCropPanel').classList.contains('hidden'),false);assert.equal(a.$('capReview').classList.contains('hidden'),true);assert.equal(a.$('capText').value,'');a.dom.window.close();
});
test('reset invalidates late recognition results',async()=>{
 const a=app();let finish;a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:()=>new Promise(r=>finish=r),terminate:async()=>{}})};
 const pending=a.run('captureRecognize()');await tick();a.run('captureReset()');finish({data:{text:'旧照片',confidence:90}});await pending;
 assert.equal(a.$('capText').value,'');assert.equal(a.$('capReview').classList.contains('hidden'),true);assert.equal(a.$('capSave').disabled,true);a.dom.window.close();
});

test('complete existing September entry, link HSK, reload and keep English hidden',async()=>{
 const a=app();a.run("db.entries.push({id:'september',simplified:'九月',pinyin:'',meaning:'',type:'expression'});db.lessons.push({id:'hsk',title:'HSK',items:[]});captureRender()");
 manual(a,'九月');a.run('captureSetSelection(0,2)');
 assert.equal(a.$('capPinyin').readOnly,false);assert.equal(a.$('capMeaning').readOnly,false);
 a.$('capPinyin').value='jiǔyuè';a.$('capMeaning').value='September';a.$('capLesson').value='hsk';a.$('capSave').click();await tick();
 assert.match(a.$('capStatus').textContent,/saved to lesson: HSK/);
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 assert.equal(saved.entries.filter(e=>e.simplified==='九月').length,1);assert.equal(saved.entries.find(e=>e.id==='september').pinyin,'jiǔyuè');assert.equal(saved.entries.find(e=>e.id==='september').meaning,'September');
 const b=app(saved);b.run("openLesson('hsk')");b.$('startPractice').click();assert.equal(b.w.document.querySelector('.py').textContent,'jiǔyuè');assert.equal(b.$('englishAnswer').textContent,'September');assert.equal(b.$('englishAnswer').classList.contains('hidden'),true);
 b.w.document.querySelector('[data-act="english"]').click();assert.equal(b.$('englishAnswer').classList.contains('hidden'),false);
 a.dom.window.close();b.dom.window.close();
});
test('existing pinyin and meaning remain protected while missing French can be completed',async()=>{
 const a=app();manual(a,'她');a.run('captureSetSelection(0,1)');assert.equal(a.$('capPinyin').readOnly,true);assert.equal(a.$('capMeaning').readOnly,true);assert.equal(a.$('capMeaningFr').readOnly,false);
 a.$('capMeaningFr').value='elle';a.$('capSave').click();await tick();assert.equal(a.run("db.entries.find(e=>e.simplified==='她').meaning_fr"),'elle');assert.match(a.$('capStatus').textContent,/Dictionary only/);a.dom.window.close();
});


test('capture saves personal entry, opens exact word, and persists dictionary review independently of SRS',async()=>{
 const a=app();manual(a,'九月');a.run('captureSetSelection(0,2)');a.$('capPinyin').value='jiǔyuè';a.$('capMeaning').value='September';a.$('capMeaningFr').value='septembre';a.$('capSave').click();await tick();
 assert.match(a.$('capStatus').textContent,/Saved on this device/);
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));const e=saved.entries.find(x=>x.simplified==='九月');assert.equal(e.dictionaryReview,'pending');assert.equal(e.sound,'dtsiuyue');
 a.w.document.querySelector('#capSaved button').click();assert.equal(a.$('dictPinyin').value,'jiǔyuè');assert.match(a.$('app').textContent,/九月/);assert.equal(a.run('currentEntry().id'),e.id);
 assert.equal(a.$('dictPronunciationHint').value,a.run('displaySound(currentEntry())'));
 a.$('dictPronunciationHint').value='djiou-yué';a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
 assert.match(a.$('dictStatus').textContent,/Marked reviewed/);
 const after=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));assert.equal(after.entries.find(x=>x.id===e.id).meaning_fr,'septembre');assert.equal(after.entries.find(x=>x.id===e.id).srsEligible,false);assert.deepEqual(after.reviews,saved.reviews);
 const b=app(after);b.run("dictionaryFilter='pending';select('library')");assert.equal([...b.w.document.querySelectorAll('[data-open]')].some(x=>x.dataset.open===e.id),false);
 b.run(`openDictionaryEntry('${e.id}')`);assert.equal(b.$('dictMeaning').value,'September');assert.equal(b.$('dictPronunciationHint').value,'djiou-yué');assert.equal(b.$('cardSoundHint').textContent,'djiou-yué');
 b.$('dictPronunciationHint').value='';b.$('dictSave').click();assert.equal(b.run('currentEntry().pronunciationHint'),undefined);assert.notEqual(b.$('dictPronunciationHint').value,'djiou-yué');
 a.dom.window.close();b.dom.window.close();
});
test('an edited pronunciation hint overrides the built-in hint in lesson practice',()=>{
 const a=app(undefined,false);
 try{
  a.run("openDictionaryEntry('s0')");
  assert.equal(a.$('dictPronunciationHint').value,'ii');
  a.$('dictPronunciationHint').value='ee (high and steady)';
  a.$('dictSave').click();
  a.run("openLesson('L1')");
  a.$('startPractice').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  a.$('app').querySelector('[data-act="pinyin"]').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  assert.equal(a.$('cardSoundHint').textContent,'ee (high and steady)');
  assert.equal(a.$('cardPinyin').textContent,'yī');
 }finally{a.dom.window.close()}
});

test('pinyin corrections preserve the original pronunciation hint and personal edits after reload',()=>{
 const state={entries:[{id:'word',simplified:'行',pinyin:'xíng',meaning:'line'}],lessons:[],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 let b;
 try{
  a.run("openDictionaryEntry('word')");
  assert.equal(a.$('dictPronunciationHint').value,'sing');
  a.$('dictPinyin').value='háng';
  a.$('dictSave').click();
  assert.equal(a.$('cardPinyin').textContent,'háng');
  assert.equal(a.$('cardSoundHint').textContent,'sing');
  assert.equal(a.run("entry('word').sound"),'sing');

  a.$('dictPronunciationHint').value='HAng';
  a.$('dictSave').click();
  assert.equal(a.$('cardPinyin').textContent,'háng');
  a.$('dictPinyin').value='háng háng';
  a.$('dictSave').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.entries.length,1);
  b=app(saved,false);
  b.run("openDictionaryEntry('word')");
  assert.equal(b.$('dictPinyin').value,'háng háng');
  assert.equal(b.$('dictPronunciationHint').value,'HAng');
  b.$('dictPronunciationHint').value='';
  b.$('dictSave').click();
  assert.equal(b.$('dictPronunciationHint').value,'sing');
  assert.equal(b.$('dictPinyin').value,'háng háng');
 }finally{a.dom.window.close();b?.dom.window.close()}
});

test('dictionary review recovers legacy captures and incomplete entries and refuses incomplete approval',()=>{
 const a=app();a.run("db.entries.push({id:'legacy',simplified:'九月',pinyin:'jiǔyuè',meaning:'September',srsEligible:false},{id:'missing',simplified:'工作',pinyin:'',meaning:''});db.examples.push({entryId:'legacy',surface:'九月',sourceType:'manual'});dictionaryFilter='pending';select('library')");
 assert.equal(a.w.document.querySelectorAll('[data-open]').length,2);
 a.run("openDictionaryEntry('missing')");a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));assert.match(a.$('dictStatus').textContent,/Not saved/);assert.notEqual(a.run("entry('missing').dictionaryReview"),'reviewed');a.dom.window.close();
});
test('correcting Chinese text updates lesson practice while preserving its saved record and source',()=>{
 const state={
  entries:[{id:'phrase',simplified:'星期五下午 Source: https://example.com',pinyin:'',meaning:'',type:'expression',srsEligible:true}],
  lessons:[{id:'easy',title:'My Easy Lesson',items:['phrase']}],
  reviews:{phrase:{next:123,strength:4,interval:5,streak:7}},
  lessonPractice:{phrase:{passes:3}},
  examples:[{entryId:'phrase',surface:'星期五下午',source:'https://example.com'}],
  palace:{}
 };
 const a=app(state,false);
 try{
  a.w.document.querySelector('nav [data-tab="library"]').click();
  a.w.document.querySelector('[data-open="phrase"]').click();
  assert.match(a.$('dictHanzi').value,/Source:/);
  assert.ok(a.$('dictPreview').querySelector('.card-glyph > .glyph'));
  a.$('dictHanzi').value='Source: https://example.com';
  a.$('dictSave').click();
  assert.match(a.$('dictStatus').textContent,/Enter the Chinese/);
  a.$('dictHanzi').value='星期五下午';
  a.$('dictPinyin').value='xīngqīwǔ xiàwǔ';
  a.$('dictMeaning').value='Friday afternoon';
  a.$('dictSave').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.entries[0].id,'phrase');
  assert.equal(saved.entries[0].simplified,'星期五下午');
  const preview=a.$('dictPreview').querySelector('.card-glyph > .glyph');
  assert.equal(preview.textContent,'星期五下午');
  assert.equal(preview.parentElement.style.getPropertyValue('--glyph-length'),'5');
  for(const key of ['lessons','reviews','lessonPractice','examples'])assert.deepEqual(saved[key],state[key]);
  a.w.document.querySelector('nav [data-tab="lessons"]').click();
  a.w.document.querySelector('[data-lesson="easy"]').click();
  a.$('startPractice').click();
  const glyph=a.$('app').querySelector('.card-glyph > .glyph');
  assert.equal(glyph.textContent,'星期五下午');
  assert.equal(glyph.parentElement.style.getPropertyValue('--glyph-length'),'5');
 }finally{a.dom.window.close()}
});

test('failed dictionary review save preserves stored and in-memory entry',()=>{
 const a=app();a.run("openDictionaryEntry('s0')");const before=a.run('JSON.stringify(db)');const stored=a.w.localStorage.getItem('mandarinAppV2');
 a.$('dictMeaning').value='changed';a.w.Storage.prototype.setItem=function(){throw Error('Storage full');};a.$('dictSave').click();assert.match(a.$('dictStatus').textContent,/Not saved/);assert.equal(a.run('JSON.stringify(db)'),before);assert.equal(a.w.localStorage.getItem('mandarinAppV2'),stored);a.dom.window.close();
});
test('review editing preserves lesson links, examples and existing SRS history; recapture requeues same entry',async()=>{
 const a=app();a.run("db.entries.find(e=>e.simplified==='她').dictionaryReview='reviewed';db.reviews.s23={next:123,strength:4,interval:5,streak:7};");
 const before=a.run('JSON.stringify(db.reviews)');manual(a,'她');a.run('captureSetSelection(0,1)');a.$('capSave').click();await tick();assert.equal(a.run("db.entries.filter(e=>e.simplified==='她').length"),1);assert.equal(a.run("db.entries.find(e=>e.simplified==='她').dictionaryReview"),'pending');
 const state=a.run('JSON.stringify([db.lessons,db.examples])');a.run("openDictionaryEntry(db.entries.find(e=>e.simplified==='她').id)");a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));assert.equal(a.run('JSON.stringify(db.reviews)'),before);assert.equal(a.run('JSON.stringify([db.lessons,db.examples])'),state);a.dom.window.close();
});
test('dictionary review detects other-tab saves and navigation keeps lesson grading on lesson word',()=>{
 const a=app();a.run("openDictionaryEntry('s0')");a.w.localStorage.setItem('mandarinAppV2','{"newTab":true}');a.$('dictMeaning').value='changed';a.$('dictSave').click();assert.match(a.$('dictStatus').textContent,/another tab/);assert.equal(a.run("entry('s0').meaning"),'one');
 a.w.localStorage.removeItem('mandarinAppV2');a.run("storageBaseline=null;select('lessons');openLesson('L2')");a.$('startPractice').click();const id=a.run('entry(activeLesson.items[0]).id');a.w.document.querySelector('[data-act="next"]').click();assert.equal(a.run(`db.lessonPractice['${id}'].passes`),1);assert.equal(a.run('db.lessonPractice.s0'),undefined);a.dom.window.close();
});

test('Palaces create a photo-backed room, link the chosen reading, and persist moved pins and removal',async()=>{
 const state={entries:[{id:'walk',simplified:'行',pinyin:'xíng',meaning:'walk'},{id:'line',simplified:'行',pinyin:'háng',meaning:'line'}],lessons:[],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 let b;
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.document.querySelector('[data-tab="palaces"]').click();
  assert.equal(a.$('palacePicker').value,'home');
  assert.equal(a.$('palaceLoadHome'),null);
  a.$('palaceNew').click();
  a.$('palaceName').value='Living Room';
  Object.defineProperty(a.$('palaceFile'),'files',{value:[new a.w.File(['photo'],'room.webp',{type:'image/webp'})]});
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  const roomId=a.$('palacePicker').value;
  assert.notEqual(roomId,'home');
  assert.equal(a.$('palacePhoto').alt,'Living Room');

  a.$('palaceAdd').click();
  const available=a.$('palaceWordResults').querySelectorAll('button').length;
  assert.ok(available>30);
  assert.equal(a.$('palaceWordCount').textContent,`${available} words available`);
  a.$('palaceWordSearch').value='hang2';
  a.$('palaceWordSearch').dispatchEvent(new a.w.Event('input'));
  const matched=a.$('palaceWordResults').querySelectorAll('button').length;
  assert.ok(matched>0&&matched<available);
  assert.equal(a.$('palaceWordCount').textContent,`${matched} ${matched===1?'match':'matches'} · ${available} words available`);
  assert.match(a.$('palaceWordResults').textContent,/háng/);
  assert.doesNotMatch(a.$('palaceWordResults').textContent,/xíng/);
  a.$('palaceWordResults').querySelector('button').click();
  a.$('palaceScene').getBoundingClientRect=()=>({left:10,top:20,width:200,height:100});
  a.$('palaceScene').dispatchEvent(new a.w.MouseEvent('click',{bubbles:true,clientX:60,clientY:80}));
  assert.equal(a.$('palaceScene').querySelector('[data-pin]').style.getPropertyValue('--x'),'25cqw');
  a.$('palaceSave').click();
  const first=JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].pins[0];
  assert.deepEqual([first.wordId,first.x,first.y],['line',.25,.6]);

  a.w.fetch=async url=>{
   assert.match(url,/subject_text=eq\./);
   return {ok:true,json:async()=>[{subject_type:'character',pinyin:'hang2',sense:'line',storage_bucket:null,vocabulary_card_path:a.run('AdminCore.BUNDLED_CARD')}]};
  };
  a.$('palaceScene').querySelector('[data-pin]').click();
  assert.match(a.$('palaceCard').textContent,/háng/);
  await tick();
  assert.equal(a.$('memoryAidDlg').open,false);
  const cardImage=a.$('palaceCard').querySelector('img');
  assert.equal(cardImage.getAttribute('src'),'./memory-palace/hui.svg');
  cardImage.dispatchEvent(new a.w.Event('load'));
  assert.equal(cardImage.classList.contains('hidden'),false);
  const sceneBeforeMove=a.$('palaceScene');
  const photoBeforeMove=a.$('palacePhoto');
  const focusArgs=[];
  sceneBeforeMove.focus=options=>focusArgs.push(options);
  assert.ok(a.$('palaceMove').compareDocumentPosition(photoBeforeMove)&a.w.Node.DOCUMENT_POSITION_FOLLOWING);
  a.$('palaceMove').click();
  assert.equal(focusArgs[0].preventScroll,true);
  assert.equal(a.$('palaceMove').getAttribute('aria-pressed'),'true');
  assert.equal(a.$('palaceCard').querySelector('img'),cardImage);
  a.$('palaceScene').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'ArrowRight'}));
  a.$('palaceScene').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter'}));
  assert.equal(a.$('palaceScene'),sceneBeforeMove);
  assert.equal(a.$('palacePhoto'),photoBeforeMove);
  assert.equal(a.$('palaceCard').querySelector('img'),cardImage);
  a.$('palaceSave').click();
  assert.equal(a.$('palaceScene'),sceneBeforeMove);
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.memoryPalaces[0].pins[0],{...first,x:.275});
  assert.deepEqual(saved.reviews,state.reviews);

  b=app(saved,false);
  b.w.document.querySelector('[data-tab="palaces"]').click();
  b.$('palacePicker').value=roomId;
  b.$('palacePicker').dispatchEvent(new b.w.Event('change'));
  const pin=b.$('palaceScene').querySelector('[data-pin]');
  assert.ok(Math.abs(parseFloat(pin.style.getPropertyValue('--x'))-27.5)<1e-9);
  pin.click();
  b.$('palaceMove').click();
  const scene=b.$('palaceScene');
  scene.getBoundingClientRect=()=>({left:0,top:0,width:100,height:200});
  scene.setPointerCapture=id=>assert.equal(id,1);
  const pointer={target:pin,pointerId:1,isPrimary:true,button:0,clientX:28,clientY:120};
  scene.onpointerdown(pointer);
  scene.onpointerup(pointer);
  scene.dispatchEvent(new b.w.MouseEvent('click',{bubbles:true,clientX:28,clientY:120}));
  assert.equal(b.$('palaceMove').getAttribute('aria-pressed'),'true');
  b.$('palaceMove').click();
  assert.equal(b.$('palaceMove').getAttribute('aria-pressed'),'false');
  b.$('palaceMove').click();
  scene.onpointerdown(pointer);
  scene.onpointermove({pointerId:1,clientX:70,clientY:110});
  assert.equal(scene.querySelector('.palace-position').style.getPropertyValue('--x'),'70cqw');
  scene.onpointerup({pointerId:1,clientX:70,clientY:110});
  assert.equal(b.$('palaceScene'),scene);
  assert.equal(b.$('palaceScene').querySelector('[data-pin]').style.getPropertyValue('--x'),'70cqw');
  b.$('palaceRemove').click();
  b.$('palaceSave').click();
  assert.deepEqual(JSON.parse(b.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].pins,[]);
 }finally{a.dom.window.close();b?.dom.window.close()}
});

test('local Palaces loads the private Home image through the admin server endpoint',async()=>{
 const a=app(undefined,false,'http://localhost:8080/mandarin/');
 try{
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.fetch=async path=>{
   assert.equal(path,'/api/learner-palace-home');
   return {ok:true,blob:async()=>new a.w.Blob(['house'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceLoadHome').click();
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Home');
  a.$('palaceSave').click();
  assert.equal(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].id,'home');
 }finally{a.dom.window.close()}
});

test('hosted Palaces lists shared Supabase templates, previews the selected photo, and saves it',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  const calls=[];
  a.w.fetch=async (url,options)=>{
   calls.push(url);
   if(options.method==='POST'){
    assert.equal(JSON.parse(options.body).prefix,'templates');
    return {ok:true,json:async()=>[{id:'bedroom',name:'bedroom.webp'},{name:'nested'}]};
   }
   assert.match(url,/\/memory_palaces\/templates\/bedroom\.webp$/);
   return {ok:true,blob:async()=>new a.w.Blob(['photo'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceNew').click();
  const source=a.$('palacePhotoSource');
  source.value='gallery';
  source.dispatchEvent(new a.w.Event('change'));
  await tick();
  const choices=a.$('palaceGalleryPhoto');
  assert.deepEqual([...choices.options].map(option=>option.value),['','templates/bedroom.webp']);
  choices.value='templates/bedroom.webp';
  choices.dispatchEvent(new a.w.Event('change'));
  await tick();
  assert.equal(a.$('palaceGalleryPreview').classList.contains('hidden'),false);
  a.$('palaceName').value='Bedroom';
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Bedroom');
  a.$('palaceSave').click();
  assert.equal(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].name,'Bedroom');
  assert.equal(calls.length,2);
  assert.throws(()=>a.run('palaceSignedURL("https://example.com/storage/v1/object/sign/memory_palaces/home.webp?token=x")'),/Paste a signed link/);
  assert.match(a.run('palaceSignedURL(SUPABASE_URL+"/storage/v1/object/sign/memory_palaces/home.webp?token=abc")'),/home\.webp\?token=abc$/);
 }finally{a.dom.window.close()}
});

test('hosted Home can import a private Supabase signed URL without persisting the URL',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.fetch=async (url,options)=>{
   assert.match(url,/\/object\/sign\/memory_palaces\/home\.webp\?token=private-test$/);
   assert.equal(options.referrerPolicy,'no-referrer');
   return {ok:true,blob:async()=>new a.w.Blob(['photo'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceChoose').click();
  const source=a.$('palacePhotoSource');
  source.value='signed';
  source.dispatchEvent(new a.w.Event('change'));
  assert.equal(a.$('palaceFile').disabled,true);
  a.$('palaceSignedURL').value=a.run('SUPABASE_URL')+'/storage/v1/object/sign/memory_palaces/home.webp?token=private-test';
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Home');
  a.$('palaceSave').click();
  const saved=a.w.localStorage.getItem('mandarinAppV2');
  assert.doesNotMatch(saved,/private-test/);
  assert.match(JSON.parse(saved).memoryPalaces[0].image,/^data:image\/webp;base64,/);
 }finally{a.dom.window.close()}
});
