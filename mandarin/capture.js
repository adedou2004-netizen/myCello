/* Camera → immutable photo → exact crop → OCR → verified text → local vocabulary. */
'use strict';
const C=CaptureCore;
const captureSession=new C.Session();
let capturePhoto=null,capturePhotoURL='',captureCropURL='',captureCropBlob=null,captureCrop={x:0,y:0,w:1,h:1};
let captureStream=null,captureCameraEpoch=0,captureWorkerPromise=null,captureWorkerEpoch=0,captureSelection=null,captureLastIndex=null;
let captureDraftTimer=null,captureMounted=false,captureDBPromise=null,captureDraftEpoch=0,captureDraftWrites=Promise.resolve(),captureDiagnostic={},captureOrigin='manual',captureSaving=false;
let captureForm={},captureResume=null,captureRange=false,captureLessonId=null,captureDestination='';
let captureLookup=null,captureLookupTimer=null,captureStep=1,captureReferences=[];
const captureLessonPreference='myCelloCaptureLastLesson';
const captureId=()=>crypto.randomUUID();
const cap=id=>globalThis.document?.getElementById(id);
function captureMessage(message,error=false){const e=cap('capStatus');if(e){e.textContent=message;e.classList.toggle('error',error);}}
function captureEsc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function captureDB(){
  if(!captureDBPromise) captureDBPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open('myCelloCapture',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('drafts');
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  }).catch(e=>{captureDBPromise=null;throw e;});
  return captureDBPromise;
}
async function captureDraftStore(action,value){
  const database=await captureDB();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('drafts',action==='get'?'readonly':'readwrite'),store=tx.objectStore('drafts');
    const request=action==='get'?store.get('current'):action==='delete'?store.delete('current'):store.put(value,'current');
    let result;request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Draft transaction cancelled.'));
  });
}
function captureCollect(){
  if(cap('capLesson'))captureForm.capLesson=captureDestination=captureLessonId||cap('capLesson').value;
  for(const name of ['capPinyin','capMeaning','capMeaningFr','capTranslation','capSourcePinyin','capSource','capNote','capKind','capExisting']) if(cap(name))captureForm[name]=cap(name).value;
}
function captureShowDestination(){
  const select=cap('capLesson');
  if(captureDestination&&![...select.options].some(option=>option.value===captureDestination))select.add(new Option('Lesson unavailable',captureDestination));
  select.value=captureDestination;
  const available=db.lessons.some(lesson=>lesson.id===captureDestination);
  select.disabled=Boolean(captureLessonId&&available);
  cap('capNewLesson').classList.toggle('hidden',select.disabled);
  cap('capLessonWarning').textContent=captureDestination&&!available?'This lesson is unavailable. Choose a lesson or Dictionary only to continue.':'';
  captureUpdateSave();
}
function captureRememberedLesson(){
  try{return localStorage.getItem(captureLessonPreference)||'';}catch{return '';}
}
function captureShowStep(step,focus=false){
  captureStep=step;
  for(const [index,id] of ['capAcquire','capReview','capSavePanel'].entries())cap(id).classList.toggle('hidden',index+1!==step);
  cap('capStep').textContent='Step '+step+' of 3';
  cap('capBack').classList.toggle('hidden',step===1&&!captureLessonId);
  cap('capFeedback'+step).append(cap('capFeedback'));
  cap(step===3?'capSaveEditor':'capReviewEditor').append(cap('capWordEditor'));
  captureUpdateSave();
  if(step===3)captureShowMissingDetails();
  if(focus){
    const heading=cap(['capAcquire','capReview','capSavePanel'][step-1]).querySelector('h2');
    heading.focus({preventScroll:true});
    cap('app').scrollIntoView({block:'start'});
  }
}
function captureBack(){
  if(captureSaving)return;
  if(captureStep===1){captureBackToLesson(captureLessonId);return;}
  captureClearSaved();
  captureMessage('');
  captureShowStep(captureStep-1,true);
  captureQueueDraft();
}
function captureQueueDraft(){
  clearTimeout(captureDraftTimer);captureDraftTimer=setTimeout(()=>capturePersistDraft(),250);
}
function capturePersistDraft(){
  if(!captureSession.text&&!captureSession.raw&&!capturePhoto)return Promise.resolve();
  captureCollect();const epoch=captureDraftEpoch;
  const snapshot={version:1,text:captureSession.text,raw:captureSession.raw,verified:captureSession.verified,photo:capturePhoto,crop:{...captureCrop},form:{...captureForm},origin:captureOrigin,selection:captureSelection,lessonId:captureDestination,lessonContextId:captureLessonId,step:captureStep,updatedAt:Date.now()};
  captureDraftWrites=captureDraftWrites.catch(()=>{}).then(()=>{if(epoch!==captureDraftEpoch)return;return captureDraftStore('put',snapshot);});
  captureDraftWrites.catch(()=>captureMessage('Draft recovery is unavailable. Keep this tab open and export a backup after saving.',true));
  return captureDraftWrites;
}
async function captureDeleteDraft(){
  clearTimeout(captureDraftTimer);captureDraftEpoch++;
  captureDraftWrites=captureDraftWrites.catch(()=>{}).then(()=>captureDraftStore('delete'));
  await captureDraftWrites;
}
function captureBackToLesson(lessonId){
  select('lessons');
  if(db.lessons.some(lesson=>lesson.id===lessonId))openLesson(lessonId);
}
function captureRender(lessonId=null){
  const hasDraft=Boolean(captureSession.text||capturePhoto);
  if(captureMounted)captureCollect();
  captureMounted=true;
  captureLessonId=lessonId??(hasDraft?captureLessonId:null);
  if(lessonId||!hasDraft)captureDestination=lessonId??captureRememberedLesson();
  cap('app').innerHTML=`<section class="capture" aria-label="Capture Chinese text">
  <div class="capture-step">
    <button id="capBack" type="button" class="${captureLessonId?'':'hidden'}">Back</button>
    <span id="capStep">Step 1 of 3</span>
  </div>
  <div id="capAcquire" class="card">
    <h2 tabindex="-1">Capture and recognize</h2>
    <p class="privacy">Photos and recognition stay on this device. Internet is needed the first time OCR assets load.</p>
    <div id="capRecover" class="hidden"><p>A previous capture draft is available.</p><div class="actions"><button id="capRestore">Restore draft</button><button id="capDiscard">Discard draft</button></div></div>
    <div id="capCamera" class="camera-view hidden"><video id="capVideo" autoplay playsinline muted aria-label="Live camera preview"></video></div>
    <div class="actions capture-input-actions"><button id="capOpen" class="primary">Open camera</button><button id="capShutter" class="hidden primary">Take picture</button><button id="capChoose">Choose image</button><button id="capManual">Enter text manually</button></div>
    <input id="capFile" class="hidden" type="file" accept="image/*"><p id="capCameraStatus" role="status"></p>
    <div id="capCropPanel" class="hidden">
      <p id="capCropHelp" class="muted">Scroll to see more of the image. Drag a corner to resize the crop. Arrow keys move it, and Shift + arrows resize it.</p>
      <div class="crop-viewport" id="capViewport" tabindex="0" role="region" aria-label="Scrollable crop preview">
        <div class="crop-stage" id="capStage">
          <img id="capPhoto" alt="Frozen captured photograph">
          <div class="crop-shade" aria-hidden="true"></div>
          <div class="crop-box" id="capBox" tabindex="0" role="group" aria-label="Text crop" aria-describedby="capCropHelp">
            ${Object.entries({nw:'top left',ne:'top right',sw:'bottom left',se:'bottom right'}).map(([corner,label])=>`<button type="button" class="crop-handle" data-handle="${corner}" aria-label="Resize ${label} corner"></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="actions"><button id="capRecognize" class="primary" disabled>Recognize text</button><button id="capCancel" class="hidden">Cancel recognition</button></div>
      <progress id="capProgress" max="1" value="0" class="hidden" aria-label="Recognition progress"></progress>
      <div class="actions"><button id="capFull">Use full image</button><button id="capRotate">Rotate 90?</button><button id="capRetake">Retake photo</button></div>
      <label for="capZoom">Preview zoom</label><select id="capZoom"><option value="100%">Fit width</option><option value="150%">150%</option><option value="200%">200%</option></select>
      <details><summary>Advanced recognition options</summary>
        <label for="capLayout">Text layout</label><select id="capLayout"><option value="6">Paragraph / multiple lines</option><option value="7">Single line</option></select>
        <label class="note"><input id="capOptimize" type="checkbox" checked style="width:auto"> Optimize oversized printed text</label>
        <p class="muted">Keep pinyin annotations outside the crop when possible.</p>
        <h3>Exact OCR crop</h3><p id="capOcrSize" class="muted"></p><img id="capCropPreview" class="crop-preview" alt="Exact crop sent to recognition">
      </details>
    </div>
    <div id="capFeedback1"><div id="capFeedback" class="capture-feedback"><p id="capStatus" class="status" role="status" aria-live="polite"></p><div id="capSaved" class="actions"></div></div></div>
    <details id="capDiagnostics" class="hidden"><summary>Development diagnostics</summary><p>Diagnostics remain in this tab.</p><pre id="capDebug"></pre></details>
  </div>
  <div id="capReview" class="card hidden">
    <h2 tabindex="-1">Review and select</h2>
    <label for="capText">Chinese source text</label><div class="capture-source"><div id="capTextSize" aria-hidden="true"></div><textarea id="capText" class="chinese" lang="zh-Hans" spellcheck="false" rows="1"></textarea></div>
    <div id="capSelectionControls">
      <p id="capSelected" class="capture-hanzi" lang="zh-Hans"></p>
      <div id="capSenses" class="hidden"><label for="capExisting">Choose the dictionary entry</label><select id="capExisting"><option value="">Select text first</option></select></div>
      <div id="capReferenceChoices" class="hidden"><label for="capReference">Choose a reading and meaning</label><select id="capReference"></select></div>
      <p id="capReviewMetadata" class="capture-metadata"></p>
      <div id="capReviewEditor"></div>
    </div>
    <div class="actions"><button id="capConfirm" class="primary">Continue</button></div>
    <div id="capFeedback2"></div>
    <details id="capPart"><summary>Select part of the text</summary>
      <p class="muted">Tap a character, select a range, or use text you highlighted in the source.</p>
      <div id="capTokens" class="selection" aria-label="Select characters from source text"></div>
      <div class="actions"><button id="capRange" aria-pressed="false">Select range</button><button id="capUseHighlight">Use highlighted text</button><button id="capSelectAll">Select whole text</button></div>
    </details>
    <details id="capCorrection"><summary>Correct with pinyin</summary>
      <label for="capPinyinCorrect">Pinyin for the character</label>
      <p class="muted">Highlight a character to replace it, or put the cursor where you want to insert one.</p>
      <input id="capPinyinCorrect" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. wu or wu3">
      <div id="capPinyinChoices" class="actions" aria-label="Chinese character suggestions"></div>
      <p id="capPinyinHelp" class="muted" aria-live="polite">Type pinyin, then choose a character.</p>
    </details>
    <details id="capOriginal" class="hidden"><summary>View original crop</summary>
      <div class="crop-review-viewport" tabindex="0" role="region" aria-label="Scrollable original crop">
        <div id="capReviewCrop" class="crop-review"><img id="capReviewPhoto" alt="Selected area of the original photograph"></div>
      </div>
    </details>
  </div>
  <div id="capSavePanel" class="card hidden">
    <h2 tabindex="-1">Save vocabulary</h2>
    <div id="capSaveForm">
      <p id="capSaveSelected" class="capture-hanzi" lang="zh-Hans"></p>
      <p id="capSaveMetadata" class="capture-metadata"></p>
      <div id="capSaveEditor"></div>
      <div class="capture-destination"><div><label for="capLesson">Add to lesson</label><select id="capLesson"><option value="">Dictionary only</option>${db.lessons.map(l=>`<option value="${captureEsc(l.id)}">${captureEsc(l.title)}</option>`).join('')}</select></div><button id="capNewLesson" type="button"${captureLessonId?' class="hidden"':''}>New lesson</button></div>
      <p id="capLessonWarning" class="error" role="status"></p>
      <div class="actions"><button id="capSave" class="primary" disabled>Save vocabulary</button></div>
      <details id="capAdditional"><summary>Additional information</summary><div class="fields">
        <div><label for="capMeaningFr">French meaning</label><input id="capMeaningFr"></div>
        <div><label for="capSourcePinyin">Pinyin in this source</label><input id="capSourcePinyin"></div>
        <div><label for="capTranslation">Source translation</label><input id="capTranslation"></div>
        <div><label for="capSource">Source title / page</label><input id="capSource"></div>
        <div><label for="capNote">Personal notes</label><input id="capNote"></div>
      </div></details>
    </div>
    <div id="capFeedback3"></div>
  </div>
  <details id="capWordEditor"><summary>Edit details or change type</summary>
    <label for="capKind">Save as</label><select id="capKind"><option value="character">Character</option><option value="expression">Expression</option><option value="sentence">More than one line</option></select>
    <p id="capLookup" class="muted"></p>
    <p id="capAttribution" class="muted hidden">Dictionary source: <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noopener noreferrer">CC-CEDICT</a> (glosses shortened) · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></p>
    <div class="fields">
      <div><label for="capPinyin">Word pinyin (tone marks)</label><input id="capPinyin" aria-describedby="capToneHelp"><p id="capToneHelp" class="muted">Use tone marks, for example ji?yu?. In pinyin correction, 1 = ?, 2 = ?, 3 = ?, 4 = ?.</p></div>
      <div><label for="capMeaning">Word meaning in English</label><input id="capMeaning"></div>
    </div><button id="capEditEntry" type="button" class="hidden">Edit existing entry in My Words</button>
  </details></section>`;
  for(const [id,fn] of Object.entries({capBack:captureBack,capOpen:captureOpenCamera,capShutter:captureShutter,capChoose:()=>cap('capFile').click(),capManual:captureManual,capFull:()=>captureChangeCrop({x:0,y:0,w:1,h:1}),capRotate:captureRotate,capRetake:captureRetake,capRecognize:captureRecognize,capCancel:()=>{captureCancel();captureMessage('Recognition cancelled. Retry or enter text manually.');},capConfirm:captureConfirm,capRange:()=>{captureRange=!captureRange;captureLastIndex=null;cap('capRange').setAttribute('aria-pressed',String(captureRange));cap('capRange').textContent=captureRange?'Range on: tap first, then last':'Select range';},capUseHighlight:captureHighlight,capSelectAll:()=>captureSetSelection(0,captureSession.text.length),capSave:captureSave,capNewLesson:captureNewLesson,capRestore:captureRestore,capDiscard:captureDiscard})) cap(id).onclick=fn;
  captureShowDestination();
  cap('capFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(file)await captureReadFile(file);};
  cap('capText').oninput=captureEditText;
  cap('capText').addEventListener('click',captureRememberCursor);
  cap('capText').addEventListener('keyup',captureRememberCursor);
  cap('capText').addEventListener('select',captureRememberCursor);
  cap('capPinyinCorrect').addEventListener('input',captureOfferPinyin);
  cap('capPinyinCorrect').addEventListener('focus',captureOfferPinyin);
  cap('capExisting').onchange=()=>{captureStopLookup();captureFillEntry();captureStartLookup();captureQueueDraft();};
  cap('capReference').onchange=captureChooseReference;
  cap('capEditEntry').onclick=()=>openDictionaryEntry(cap('capExisting').value);
  cap('capLesson').onchange=()=>{captureLessonId=null;captureDestination=cap('capLesson').value;captureShowDestination();captureQueueDraft();};
  cap('capLesson').oninput=()=>{if(!cap('capLesson').disabled){captureDestination=cap('capLesson').value;captureShowDestination();captureQueueDraft();}};
  for(const id of ['capPinyin','capMeaning','capMeaningFr','capTranslation','capSourcePinyin','capSource','capNote','capKind'])cap(id).oninput=()=>{
    if(id==='capKind'){captureStopLookup();captureStartLookup();}
    captureQueueDraft();captureUpdateSave();
  };
  cap('capOptimize').onchange=()=>captureChangeCrop({...captureCrop});
  cap('capLayout').onchange=()=>{captureCancel();captureSession.verified=false;captureUpdateVerified();};
  cap('capZoom').onchange=captureZoom;
  captureBindCrop();
  const debug=location.hostname==='localhost'||location.hostname==='127.0.0.1'||new URLSearchParams(location.search).get('captureDebug')==='1';
  cap('capDiagnostics').classList.toggle('hidden',!debug);
  if(hasDraft){captureShowState();}
  else {const epoch=captureDraftEpoch;captureDraftStore('get').then(draft=>{if(captureMounted&&epoch===captureDraftEpoch&&draft){captureResume=draft;cap('capRecover').classList.remove('hidden');}}).catch(()=>captureMessage('Draft recovery is unavailable in this browser.',true));}
  if(!hasDraft)captureShowStep(1);
}
function captureShowState(){
  if(!captureMounted)return;
  cap('capCropPanel').classList.toggle('hidden',!capturePhoto);
  cap('capText').value=captureSession.text;
  if(capturePhoto)captureDisplayPhoto();
  else cap('capOriginal').classList.add('hidden');
  captureUpdateVerified();
  if(C.han(captureSession.text)){
    const {start,end}=captureSelection||{start:0,end:captureSession.text.length};
    captureSetSelection(start,end,false);
    const existing=cap('capExisting');
    if([...existing.options].some(option=>option.value===captureForm.capExisting))existing.value=captureForm.capExisting;
    captureFillEntry();
  }
  for(const [name,value] of Object.entries(captureForm))if(cap(name)&&!cap(name).readOnly&&!['capLesson','capExisting'].includes(name))cap(name).value=value;
  captureShowDestination();
  captureShowStep(captureStep===3&&!captureSession.verified?2:captureStep);
  if(captureSelection)captureStartLookup();
}
async function captureRestore(){
  const d=captureResume;if(!d)return;
  captureSession.clear();captureSession.text=String(d.text||'');captureSession.raw=String(d.raw||'');captureSession.verified=!!d.verified&&C.han(captureSession.text);
  capturePhoto=d.photo||null;captureCrop=d.crop||{x:0,y:0,w:1,h:1};captureForm=d.form||{};captureOrigin=d.origin||'manual';captureSelection=d.selection||null;
  captureStep=d.step===1?1:d.step===2?2:captureSession.verified?3:captureSession.text?2:1;
  captureDestination=captureLessonId??d.lessonContextId??d.lessonId??captureForm.capLesson??captureRememberedLesson();
  if(!captureLessonId&&d.lessonContextId)captureRender(d.lessonContextId);
  else captureShowState();
  cap('capRecover').classList.add('hidden');captureShowStep(captureStep,true);captureMessage('Draft restored. Check the text and selected word before saving.');
}
async function captureDiscard(){
  try{await captureDeleteDraft();captureResume=null;cap('capRecover').classList.add('hidden');captureMessage('Draft discarded.');}catch(e){captureMessage('Could not discard the saved draft.',true);}
}
function captureStopCamera(){
  captureCameraEpoch++;if(captureStream){captureStream.getTracks().forEach(t=>t.stop());captureStream=null;}
  if(cap('capVideo'))cap('capVideo').srcObject=null;
  if(cap('capCamera'))cap('capCamera').classList.add('hidden');
  if(cap('capShutter'))cap('capShutter').classList.add('hidden');
}
function captureReset(){
  captureDestination=captureLessonId||cap('capLesson').value;
  captureCancel();captureSession.clear();capturePreviewEpoch++;
  capturePhoto=null;captureCropBlob=null;captureCrop={x:0,y:0,w:1,h:1};
  captureSelection=null;captureLastIndex=null;captureForm={};captureResume=null;captureRange=false;captureOrigin='photo';
  captureCorrectionCursor={start:0,end:0};captureDiagnostic={};
  for(const url of [capturePhotoURL,captureCropURL])if(url)URL.revokeObjectURL(url);
  capturePhotoURL='';captureCropURL='';
  for(const id of ['capPhoto','capCropPreview','capReviewPhoto']){cap(id).onload=null;cap(id).removeAttribute('src');}
  for(const id of ['capCropPanel','capRecover','capOriginal'])cap(id).classList.add('hidden');
  for(const id of ['capPart','capCorrection','capAdditional','capWordEditor','capOriginal'])cap(id).open=false;
  for(const id of ['capText','capPinyinCorrect','capPinyin','capMeaning','capMeaningFr','capTranslation','capSourcePinyin','capSource','capNote']){cap(id).value='';cap(id).readOnly=false;}
  for(const id of ['capPinyinChoices','capTokens','capSelected','capLookup'])cap(id).replaceChildren();
  cap('capAttribution')?.classList.add('hidden');
  cap('capExisting').innerHTML='<option value="">Select text first</option>';
  cap('capSenses').classList.add('hidden');
  captureShowDestination();cap('capKind').value='character';
  cap('capLayout').selectedIndex=0;
  cap('capZoom').selectedIndex=0;cap('capStage').style.removeProperty('--crop-zoom');
  cap('capViewport').scrollLeft=cap('capViewport').scrollTop=0;
  cap('capOcrSize').textContent='';
  cap('capRange').setAttribute('aria-pressed','false');cap('capRange').textContent='Select range';
  cap('capProgress').value=0;cap('capCameraStatus').textContent='';
  captureClearSaved();captureMessage('');captureDebug();captureBusy(false);captureUpdateVerified();captureShowStep(1);
  // Invalidate queued draft writes synchronously; delete after any write already in flight.
  captureDeleteDraft().catch(()=>captureMessage('Could not clear the previous recovery draft.',true));
}
async function captureOpenCamera(){
  if(captureSession.busy)captureCancel();
  captureStopCamera();const epoch=captureCameraEpoch;
  if(!navigator.mediaDevices?.getUserMedia){captureMessage('Camera is unavailable. Choose an image or enter text manually.',true);return;}
  cap('capCameraStatus').textContent='Opening camera…';
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if(epoch!==captureCameraEpoch||!captureMounted){stream.getTracks().forEach(t=>t.stop());return;}
    captureStream=stream;const v=cap('capVideo');v.srcObject=stream;cap('capCamera').classList.remove('hidden');await v.play();
    if(epoch!==captureCameraEpoch||!captureMounted)return;
    cap('capShutter').classList.remove('hidden');cap('capCameraStatus').textContent='Take a picture, then select the text on the frozen photograph.';
  }catch(e){if(epoch!==captureCameraEpoch||!captureMounted)return;captureStopCamera();cap('capCameraStatus').textContent=e.name==='NotAllowedError'?'Camera permission was denied. Choose an image, or enable camera access in your browser.':e.name==='NotFoundError'?'No camera was found. Choose an image instead.':'Camera could not start. Close other camera apps and retry, or choose an image.';}
}
function captureCanvasBlob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not create the image.')),'image/png'));}
async function captureShutter(){
  const v=cap('capVideo');if(!v?.videoWidth||v.readyState<2){captureMessage('The camera is not ready yet. Try again.',true);return;}
  const epoch=captureCameraEpoch;
  try{
    const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;
    canvas.getContext('2d').drawImage(v,0,0);
    const blob=await captureCanvasBlob(canvas);
    if(!captureMounted||epoch!==captureCameraEpoch)return;
    captureStopCamera();await captureAcceptPhoto(blob);
  }catch(e){if(captureMounted&&epoch===captureCameraEpoch)captureMessage(e.message,true);}
}
async function captureReadFile(file){
  // ImageBitmap applies EXIF orientation once; storing the normalized PNG avoids double rotation.
  if(captureSession.busy)captureCancel();
  captureStopCamera();const token=captureCameraEpoch;
  captureMessage('Opening image…');
  try{
    const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
    if(!captureMounted||token!==captureCameraEpoch){bitmap.close();return;}
    if(bitmap.width*bitmap.height>36000000){bitmap.close();throw Error('This image is too large for mobile recognition. Choose a photo under 36 megapixels.');}
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
    const blob=await captureCanvasBlob(canvas);if(!captureMounted||token!==captureCameraEpoch)return;
    await captureAcceptPhoto(blob);captureStopCamera();
  }catch(e){if(captureMounted&&token===captureCameraEpoch)captureMessage('Could not open that image. Try JPEG, PNG, or a screenshot. '+e.message,true);}
}
async function captureAcceptPhoto(blob){
  if(captureSession.text&&!confirm('Replace this text and its draft with a new image?'))return;
  captureReset();capturePhoto=blob;
  cap('capRecover').classList.add('hidden');captureClearSaved();captureShowState();captureMessage('Photograph frozen. Select the text area, check the crop, then recognize.');captureQueueDraft();
}
function captureDisplayPhoto(centerCrop=false){
  capturePreviewEpoch++;
  captureCropBlob=null;cap('capRecognize').disabled=true;
  if(capturePhotoURL)URL.revokeObjectURL(capturePhotoURL);capturePhotoURL=URL.createObjectURL(capturePhoto);
  const image=cap('capPhoto');
  image.onload=()=>{
    capturePositionBox();
    if(centerCrop)captureZoom();
    capturePreviewCrop();
  };
  image.src=cap('capReviewPhoto').src=capturePhotoURL;
}
function capturePositionBox(){
  const {x,y,w,h}=captureCrop,stage=cap('capStage');
  for(const [name,value] of Object.entries({left:x,top:y,right:x+w,bottom:y+h})){
    stage.style.setProperty('--crop-'+name,value*100+'%');
  }
  cap('capBox').setAttribute('aria-label',`Text crop: left ${Math.round(x*100)}%, top ${Math.round(y*100)}%, width ${Math.round(w*100)}%, height ${Math.round(h*100)}%. Arrow keys move; Shift and arrows resize.`);
}
function captureZoom(){
  const viewport=cap('capViewport'),stage=cap('capStage');
  stage.style.setProperty('--crop-zoom',cap('capZoom').value);
  const view=viewport.getBoundingClientRect(),photo=cap('capPhoto').getBoundingClientRect();
  viewport.scrollLeft+=photo.left+(captureCrop.x+captureCrop.w/2)*photo.width-view.left-viewport.clientWidth/2;
  viewport.scrollTop+=photo.top+(captureCrop.y+captureCrop.h/2)*photo.height-view.top-viewport.clientHeight/2;
}
function captureChangeCrop(next,prepare=true){
  captureCancel();captureCrop=next;captureSession.raw='';captureSelection=null;captureLastIndex=null;captureClearSaved();captureDiagnostic={...captureDiagnostic,raw:'',lines:[],state:'Crop changed; previous recognition invalidated'};capturePositionBox();captureUpdateVerified();if(captureSession.text)captureMessage('Crop changed. Your corrected text is kept as a draft. Recognize again, or check and confirm the draft.');
  if(prepare)capturePreviewCrop();
  captureQueueDraft();
}
let capturePreviewEpoch=0;
async function capturePreviewCrop(){
  const image=cap('capPhoto');if(!image?.naturalWidth)return;
  const epoch=++capturePreviewEpoch;captureCropBlob=null;cap('capRecognize').disabled=true;
  const p=C.cropPixels(captureCrop,image.naturalWidth,image.naturalHeight),canvas=document.createElement('canvas');canvas.width=p.width;canvas.height=p.height;
  canvas.getContext('2d').drawImage(image,p.x,p.y,p.width,p.height,0,0,p.width,p.height);
  try{
    let ocrCanvas=canvas,scale=1;
    if(cap('capOptimize').checked){
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,rows=new Uint32Array(canvas.height);
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const i=(y*canvas.width+x)*4;if((pixels[i]+pixels[i+1]+pixels[i+2])/3<160)rows[y]++;}
      scale=C.textScale(rows,canvas.width);
      if(scale!==1){ocrCanvas=document.createElement('canvas');ocrCanvas.width=Math.max(1,Math.round(canvas.width*scale));ocrCanvas.height=Math.max(1,Math.round(canvas.height*scale));ocrCanvas.getContext('2d').drawImage(canvas,0,0,ocrCanvas.width,ocrCanvas.height);}
    }
    const blob=await captureCanvasBlob(ocrCanvas);if(!captureMounted||epoch!==capturePreviewEpoch)return;
    if(captureCropURL)URL.revokeObjectURL(captureCropURL);captureCropURL=URL.createObjectURL(blob);captureCropBlob=blob;
    cap('capCropPreview').src=captureCropURL;
    cap('capOcrSize').textContent=`OCR input: ${ocrCanvas.width} × ${ocrCanvas.height} pixels`+(scale===1?'.':` (${Math.round(scale*100)}% of the source crop for oversized print).`);
    cap('capReviewCrop').style.aspectRatio=`${p.width} / ${p.height}`;
    Object.assign(cap('capReviewPhoto').style,{
      width:image.naturalWidth/p.width*100+'%',
      left:-p.x/p.width*100+'%',
      top:-p.y/p.height*100+'%'
    });
    cap('capOriginal').classList.remove('hidden');cap('capRecognize').disabled=captureSession.busy;
    captureDiagnostic={...captureDiagnostic,source:{width:image.naturalWidth,height:image.naturalHeight},crop:p,ocrImage:{width:ocrCanvas.width,height:ocrCanvas.height,scale}};captureDebug();
  }catch(e){captureMessage(e.message,true);}
}
function captureBindCrop(){
  const box=cap('capBox');let drag=null;
  function point(event){
    const rect=cap('capPhoto').getBoundingClientRect();
    return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};
  }
  box.onpointerdown=e=>{
    if(e.button!==0||drag||!cap('capPhoto').naturalWidth)return;
    const corner=e.target.closest('.crop-handle');
    if(!corner&&e.pointerType==='touch')return;
    let handle='move',distance=Infinity;
    if(corner){
      handle=corner.dataset.handle;
      for(const button of box.querySelectorAll('.crop-handle')){
        const {left,right,top,bottom}=button.getBoundingClientRect();
        if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)continue;
        const dx=e.clientX-(left+right)/2,dy=e.clientY-(top+bottom)/2;
        const squared=dx*dx+dy*dy;
        if(squared<distance){handle=button.dataset.handle;distance=squared;}
      }
    }
    drag={pointer:e.pointerId,start:{...captureCrop},point:point(e),handle};
    box.setPointerCapture(e.pointerId);e.preventDefault();
  };
  box.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    const current=point(e);
    captureCrop=C.moveCrop(drag.start,current.x-drag.point.x,current.y-drag.point.y,drag.handle);
    capturePositionBox();
  };
  box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    drag=null;captureChangeCrop({...captureCrop});
  };
  box.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const dx=e.key==='ArrowLeft'?-.01:e.key==='ArrowRight'?.01:0,dy=e.key==='ArrowUp'?-.01:e.key==='ArrowDown'?.01:0;captureChangeCrop(C.moveCrop(captureCrop,dx,dy,e.shiftKey?(e.target.dataset.handle||'se'):'move'));};
}
async function captureRotate(){
  if(!capturePhoto)return;captureCancel();const token=++captureSession.revision;
  try{
    const bitmap=await createImageBitmap(capturePhoto),canvas=document.createElement('canvas');
    canvas.width=bitmap.height;canvas.height=bitmap.width;
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(bitmap,0,0);bitmap.close();
    const blob=await captureCanvasBlob(canvas);
    if(!captureMounted||token!==captureSession.revision)return;
    const {x,y,w,h}=captureCrop;
    capturePhoto=blob;
    captureChangeCrop({x:Math.max(0,1-(y+h)),y:x,w:h,h:w},false);
    captureDisplayPhoto(true);
  }catch(e){if(captureMounted&&token===captureSession.revision)captureMessage('Could not rotate the image.',true);}
}
function captureClearSaved(){
  cap('capSaved')?.replaceChildren();
  cap('capSaveForm')?.classList.remove('hidden');
}
function captureRetake(){
  captureOpenCamera();
}
function captureManual(){
  if(captureSession.busy)captureCancel();
  captureStopCamera();
  if(!captureSession.text)captureOrigin='manual';
  if(captureSession.text&&!captureSelection)captureSetSelection(0,captureSession.text.length);
  captureShowStep(2,true);cap('capText').focus();
  captureMessage('');captureQueueDraft();
}
function captureStopWorker(){
  captureWorkerEpoch++;
  const worker=captureWorkerPromise;captureWorkerPromise=null;
  if(worker)worker.then(w=>w.terminate()).catch(()=>{});
}
function captureCancel(){
  captureSession.invalidate();captureStopWorker();captureStopLookup();
  captureBusy(false);captureUpdateVerified();
}
function captureBusy(busy){if(!captureMounted)return;cap('capRecognize').disabled=busy||!captureCropBlob;cap('capCancel').classList.toggle('hidden',!busy);cap('capProgress').classList.toggle('hidden',!busy);cap('capText').disabled=busy;cap('capConfirm').disabled=busy;captureUpdateSave();}
async function captureGetWorker(token){
  if(!window.Tesseract)throw Error('OCR library did not load. Check your connection and reload; manual entry is still available.');
  if(!captureWorkerPromise){
    const epoch=captureWorkerEpoch;
    captureWorkerPromise=Tesseract.createWorker('chi_sim',1,{langPath:'https://cdn.jsdelivr.net/npm/@tesseract.js-data/chi_sim@1.0.0/4.0.0_best_int',logger:m=>{if(captureMounted&&captureSession.busy){cap('capProgress').value=m.progress||0;captureMessage((m.status==='recognizing text'?'Recognizing selected area':'Loading Chinese recognition')+'… '+Math.round((m.progress||0)*100)+'%');}}}).then(w=>{if(epoch!==captureWorkerEpoch){w.terminate().catch(()=>{});throw Error('Recognition cancelled.');}return w;}).catch(e=>{if(epoch===captureWorkerEpoch)captureWorkerPromise=null;throw e;});
  }
  return captureWorkerPromise;
}
async function captureRecognize(){
  if(!captureCropBlob||captureSession.busy)return;
  if(captureSession.text&&!confirm('Recognize this crop again? This replaces the current corrected text.'))return;
  captureStopLookup();captureClearSaved();
  const token=captureSession.begin(),blob=captureCropBlob,started=performance.now();captureBusy(true);captureMessage('Loading Chinese recognition…');
  captureDiagnostic={...captureDiagnostic,captureRevision:token.revision,job:token.job,engine:'Tesseract.js 5.1.1',language:'chi_sim',layout:cap('capLayout').value};
  const timeout=setTimeout(()=>{if(captureSession.current(token)&&captureMounted){captureCancel();captureMessage('Recognition timed out. Try a smaller crop, a clearer photograph, or manual entry.',true);}},90000);
  try{
    const worker=await captureGetWorker(token);if(!captureSession.current(token))return;
    await worker.setParameters({tessedit_pageseg_mode:cap('capLayout').value,preserve_interword_spaces:'1'});
    const result=await worker.recognize(blob);if(!captureMounted||!captureSession.current(token))return;
    captureDiagnostic={...captureDiagnostic,elapsedMs:Math.round(performance.now()-started),confidence:result.data.confidence,raw:result.data.text,lines:result.data.lines?.map(l=>({text:l.text,confidence:l.confidence,bbox:l.bbox}))};captureDebug();
    if(!C.han(result.data.text||'')){
      captureMessage('No Chinese text recognized. Retry with a closer crop or enter the text manually.',true);
      return;
    }
    captureSession.apply(token,result.data);captureOrigin='photo';
    cap('capText').value=captureSession.text;captureEditText();captureShowStep(2,true);
    if(result.data.confidence<65)captureMessage('Low-confidence result. Compare the text with the original crop.',true);
    else captureMessage('');
    captureQueueDraft();
  }catch(e){if(captureMounted&&captureSession.current(token)){captureMessage('Recognition failed. '+e.message+' Retry or enter text manually.',true);captureQueueDraft();}}
  finally{clearTimeout(timeout);if(captureSession.current(token)){captureSession.busy=false;captureBusy(false);}}
}
function captureDebug(){if(cap('capDebug'))cap('capDebug').textContent=JSON.stringify(captureDiagnostic,null,2);}

// Lightweight on-page pinyin correction: no keyboard switch and no remote request.
// A small common-character index complements the user's saved vocabulary.
// Candidates are suggestions, never automatically substituted into OCR text.
let captureCorrectionCursor={start:0,end:0};
const capturePinyinCommon={
'a':'啊阿','ai':'爱矮挨','an':'安按案','ba':'八把爸吧','bai':'白百摆','ban':'半班办','bao':'包报抱','bei':'北杯被','ben':'本奔','bi':'比笔必','bian':'边变便','bu':'不步部',
'cha':'茶查差','chang':'长常唱','che':'车','chi':'吃迟持','chu':'出初','chuan':'穿船','ci':'次词','cong':'从聪','cuo':'错',
'da':'大打答','dan':'但单蛋','dao':'到道刀','de':'的得地','deng':'等灯','di':'地第弟低','dian':'点电店','dong':'东动冬','dou':'都豆','du':'读度','dui':'对','duo':'多朵',
'er':'二儿耳','fa':'发法','fan':'饭反翻','fang':'方房放','fei':'飞非','fen':'分份','feng':'风','fu':'父复服福',
'gao':'高告','ge':'个哥歌','gei':'给','gen':'跟根','gong':'工公共','gou':'狗够','guo':'国过果',
'hai':'还海孩','han':'汉汗','hao':'好号','he':'和喝河','hen':'很','hou':'后','hua':'话花画','huan':'欢换','hui':'会回','huo':'火活',
'ji':'几机鸡记','jia':'家加假','jian':'见件间建','jiang':'讲江','jiao':'叫教角','jie':'姐接节','jin':'今进近','jing':'京经','jiu':'九久就','ju':'句',
'kai':'开','kan':'看','ke':'可课客','kou':'口','kuai':'快块','lai':'来','lan':'蓝','lao':'老','le':'了乐','lei':'累','li':'里理力','lian':'脸连','liang':'两亮','lin':'林','ling':'零','liu':'六流','long':'龙','lou':'楼','lu':'路录','lv':'绿',
'ma':'妈马吗','mai':'买卖','man':'慢满','mao':'猫毛','mei':'没美每','men':'们门','mi':'米','mian':'面','ming':'名明','mo':'末','mu':'木母目',
'na':'那拿','nai':'奶','nan':'男南难','ne':'呢','nei':'内','neng':'能','ni':'你','nian':'年','nin':'您','niu':'牛','nong':'农','nu':'努','nv':'女',
'pa':'怕爬','peng':'朋','pi':'皮','piao':'票','ping':'平苹','po':'破','qi':'七起气','qian':'前钱千','qiang':'强','qiao':'桥','qin':'亲','qing':'请清青','qiu':'秋球','qu':'去取',
'ran':'然','rang':'让','ren':'人认','ri':'日','rong':'容','rou':'肉','ru':'入如','san':'三','se':'色','sha':'沙','shan':'山','shang':'上商','shao':'少烧','she':'社','shen':'什身神','sheng':'生声','shi':'是十时事市师','shou':'手首','shu':'书树数','shui':'水谁睡','shuo':'说','si':'四思','song':'送','su':'素','sui':'岁',
'ta':'他她它','tai':'太台','tan':'谈','tang':'汤糖','tian':'天田甜','ting':'听停','tong':'同通','tou':'头','tu':'土图','tui':'推',
'wa':'娃','wai':'外','wan':'万晚完','wang':'王往忘','wei':'为位未','wen':'问文','wo':'我','wu':'午五无物武舞屋乌吴务',
'xi':'西洗喜习','xia':'下夏','xian':'先现线','xiang':'想向像','xiao':'小笑校','xie':'写些谢','xin':'新心','xing':'行星','xiong':'兄','xiu':'休','xu':'学需','xue':'学雪',
'ya':'呀牙','yan':'眼言','yang':'样羊','yao':'要药','ye':'也夜','yi':'一衣以意已医','yin':'音因','ying':'英应','yong':'用永','you':'有又友右','yu':'雨语鱼月','yuan':'元远园','yue':'月越',
'zai':'在再','zan':'咱','zao':'早','ze':'则','zen':'怎','zhan':'站','zhang':'张长','zhao':'找照','zhe':'这着','zhen':'真','zheng':'正整','zhi':'只知纸之','zhong':'中种重','zhou':'周州','zhu':'主住猪','zhuan':'转','zi':'子字自','zou':'走','zu':'足组','zuo':'做作坐左'
};
function capturePinyinKey(text){
  return String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ü|v/g,'u').replace(/[1-5]/g,'').replace(/[^a-z]/g,'');
}
function captureRememberCursor(){
  const field=cap('capText');if(!field)return;
  captureCorrectionCursor={start:field.selectionStart,end:field.selectionEnd};
}
function captureOfferPinyin(){
  const input=cap('capPinyinCorrect'),root=cap('capPinyinChoices'),help=cap('capPinyinHelp');
  if(!input||!root)return;
  const key=capturePinyinKey(input.value);root.replaceChildren();
  if(!key){help.textContent='Type pinyin (tone marks or numbers optional), then choose a character.';return;}
  const candidates=[];
  function add(text){for(const ch of Array.from(String(text||''))){if(/[\u3400-\u9fff]/u.test(ch)&&!candidates.includes(ch))candidates.push(ch);}}
  add(capturePinyinCommon[key]||'');
  for(const entry of db.entries||[]){
    if(capturePinyinKey(entry.pinyin)===key)add(entry.simplified||entry.hanzi||'');
  }
  if(!candidates.length){help.textContent='No suggestion found for '+input.value+'. Try another spelling, or add the character with a Chinese keyboard.';return;}
  for(const ch of candidates.slice(0,32)){
    const button=document.createElement('button');button.type='button';button.textContent=ch;button.lang='zh-Hans';
    button.style.cssText='font-size:27px;min-width:46px;min-height:46px;padding:5px 10px;border:1px solid #cbd5c7;border-radius:9px;background:#f3faf0;color:#17251b';
    button.onclick=()=>captureInsertCorrection(ch);root.append(button);
  }
  help.textContent='Select a character in the OCR text to replace it, or put the cursor where you want to insert. Then tap a candidate. Confirm the corrected sentence afterward.';
}
function captureInsertCorrection(ch){
  const field=cap('capText');if(!field)return;
  const old=field.value;let {start,end}=captureCorrectionCursor;
  start=Math.max(0,Math.min(start,old.length));end=Math.max(start,Math.min(end,old.length));
  field.value=old.slice(0,start)+ch+old.slice(end);
  const next=start+ch.length;field.focus();field.setSelectionRange(next,next);
  captureCorrectionCursor={start:next,end:next};
  captureEditText();
  cap('capPinyinCorrect').value='';captureOfferPinyin();
}

function captureEditText(event){
  captureStopLookup();captureClearSaved();
  captureSession.edit(cap('capText').value);
  captureSelection=null;captureLastIndex=null;
  captureUpdateVerified();
  if(C.han(captureSession.text)){
    captureSetSelection(0,captureSession.text.length,!event);
    if(event)captureLookupTimer=setTimeout(()=>{captureLookupTimer=null;captureStartLookup();},250);
  }
  else{
    cap('capExisting').replaceChildren();
    cap('capSenses').classList.add('hidden');
    cap('capLookup').textContent='';
    captureFillEntry();
  }
  captureQueueDraft();
}
function captureConfirm(){
  try{
    const raw=cap('capText').value,text=C.normalize(raw);
    if(raw!==captureSession.text)captureEditText();
    if(!C.han(text))throw Error('Enter Chinese text before continuing.');
    if(!captureSelection||!C.han(captureSelection.text))throw Error('Select the Chinese text you want to save.');
    if(!cap('capSenses').classList.contains('hidden')&&!cap('capExisting').value){
      cap('capExisting').focus();throw Error('Choose the reading and meaning you want to save.');
    }
    const {start,end}=captureSelection,leading=raw.normalize('NFC').length-raw.normalize('NFC').trimStart().length;
    const offset=index=>Math.max(0,Math.min(text.length,raw.slice(0,index).normalize('NFC').length-leading));
    captureSelection={start:offset(start),end:offset(end),text:text.slice(offset(start),offset(end))};
    captureSession.edit(text);captureSession.confirm();cap('capText').value=text;
    captureUpdateVerified();captureMessage('');
    const hosted=Boolean(dictionaryAccountRelease&&dictionaryAuth?.account());
    if(captureLookupTimer||hosted&&!captureLookup?.hosted)captureStartLookup(hosted);
    captureShowStep(3,true);
    captureUpdateSave();captureQueueDraft();
  }catch(e){captureMessage(e.message,true);}
}
function captureUpdateVerified(){
  if(!captureMounted)return;
  cap('capManual').textContent=captureSession.text?'Review current text':'Enter text manually';
  cap('capTextSize').textContent=cap('capText').value+' ';
  cap('capSelectionControls').classList.toggle('hidden',!C.han(captureSession.text));
  captureRenderTokens();captureMarkSelection();captureUpdateSave();
}
function captureRenderTokens(){
  const root=cap('capTokens');root.replaceChildren();let offset=0;
  for(const char of captureSession.text){
    const start=offset;
    const end=start+char.length;
    offset=end;
    if(char==='\n'){root.append(document.createElement('br'));continue;}
    const button=document.createElement('button');button.type='button';button.textContent=char;button.lang='zh-Hans';button.dataset.start=start;button.dataset.end=end;button.setAttribute('aria-label','Select '+char);
    button.onclick=e=>{if((e.shiftKey||captureRange)&&captureLastIndex!==null)captureSetSelection(Math.min(captureLastIndex,start),Math.max(captureLastIndex+([...captureSession.text.slice(captureLastIndex)][0]?.length||1),end));else{captureLastIndex=start;captureSetSelection(start,end);}};
    root.append(button);
  }

}
function captureHighlight(){
  const {selectionStart,selectionEnd}=cap('capText');
  const {start,end}=selectionStart!==selectionEnd?{start:selectionStart,end:selectionEnd}:captureCorrectionCursor;
  captureSetSelection(start,end);
}
function captureSetSelection(start,end,lookup=true){
  const text=captureSession.text.slice(start,end);
  if(!C.han(text)){captureMessage('Highlight or tap the Chinese text to save.',true);return;}
  captureStopLookup();
  captureSelection={start,end,text};
  captureMarkSelection();
  const normalized=C.normalize(text);
  cap('capKind').value=[...normalized].length===1?'character':/^[\p{Script=Han}]{2,16}$/u.test(normalized)?'expression':'sentence';
  const candidates=C.findEntries(db,text);
  cap('capExisting').replaceChildren(...candidates.map(e=>new Option(e.simplified+' · '+(e.pinyin||'reading missing')+' · '+(e.meaning||'meaning missing'),e.id)));
  if(candidates.length!==1){
    cap('capExisting').prepend(new Option(candidates.length?'Choose a reading and meaning':'New dictionary entry',''));
    cap('capExisting').value='';
  }
  cap('capSenses').classList.toggle('hidden',candidates.length<2);
  cap('capLookup').textContent=candidates.length?'Existing entries keep their saved details and review history.':'New entry: enter the reading and meaning if known, or save for later review.';
  captureFillEntry();captureUpdateSave();captureQueueDraft();
  if(lookup)captureStartLookup();
}
function captureMarkSelection(){
  for(const button of cap('capTokens').querySelectorAll('button')){
    const selected=Boolean(captureSelection&&Number(button.dataset.start)>=captureSelection.start&&Number(button.dataset.end)<=captureSelection.end);
    button.classList.toggle('on',selected);button.setAttribute('aria-pressed',String(selected));
  }
}
function captureFillEntry(){
  const entry=db.entries.find(item=>item.id===cap('capExisting').value);
  for(const [id,key] of [['capPinyin','pinyin'],['capMeaning','meaning'],['capMeaningFr','meaning_fr']]){
    cap(id).value=entry?.[key]||'';cap(id).readOnly=Boolean(C.normalize(entry?.[key]));
  }
  cap('capEditEntry').classList.toggle('hidden',!entry);
  captureUpdateSave();
}
function captureStopLookup(){
  clearTimeout(captureLookupTimer);captureLookupTimer=null;
  captureLookup?.controller.abort();
  captureLookup=null;
  cap('capAttribution')?.classList.add('hidden');
  captureReferences=[];
  cap('capReferenceChoices')?.classList.add('hidden');
}
function captureReferenceWords(query,signal){
  if(typeof Worker==='undefined'||signal.aborted)return Promise.resolve({words:[]});
  return new Promise(resolve=>{
    let worker;
    try{worker=new Worker('./lesson-dictionary-worker.js?v=1');}catch{resolve({words:[]});return;}
    function finish(result){
      clearTimeout(timeout);signal.removeEventListener('abort',cancel);worker.terminate();resolve(result);
    }
    const cancel=()=>finish({words:[]});
    const timeout=setTimeout(cancel,12000);
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=cancel;
    worker.onmessage=({data})=>{
      const exact=(data.words||[]).filter(word=>word.simplified===query||word.traditional===query);
      const words=exact.map(word=>{
        const glosses=word.meaning.split('; ').filter(gloss=>!C.han(gloss)&&/\p{L}/u.test(gloss));
        while(glosses.join('; ').length>240)glosses.pop();
        return {pinyin:AdminCore.displayPinyin(word.pinyin),meaning:glosses.join('; '),reference:true};
      });
      finish({words,ambiguous:Boolean(data.more)||exact.length>1});
    };
    try{worker.postMessage({query,request:1});}catch{cancel();}
  });
}
async function captureFindMetadata(text,signal,hosted){
  let ambiguous=false;
  if(hosted&&dictionaryAccountRelease&&dictionaryAuth?.account()){
    try{
      const response=await dictionaryAuth.send({method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'capture-lookup',hanzi:text}),signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])},()=>!signal.aborted);
      if(response.ok){
        const result=await response.json();
        ambiguous=Boolean(result.ambiguous);
        const word=result.word;
        if(!ambiguous&&word&&(word.hanzi===text||word.traditional_hanzi===text))return {words:[{pinyin:word.pinyin,meaning:word.meaning_en,id:word.id}]};
      }
    }catch{}
  }
  if(signal.aborted)return {words:[]};
  const published=C.findEntries({entries:[...sharedWords.values()]},text).filter(word=>word.pinyin&&word.meaning);
  if(published.length)return {words:published,ambiguous:ambiguous||published.length>1};
  const reference=await captureReferenceWords(text,signal);
  return {...reference,ambiguous:ambiguous||reference.ambiguous};
}
function captureStartLookup(hosted=captureSession.verified){
  const text=C.normalize(captureSelection?.text),existingId=cap('capExisting').value;
  const pinyin=cap('capPinyin'),meaning=cap('capMeaning');
  if(cap('capKind').value==='sentence'||!/^\p{Script=Han}{1,16}$/u.test(text)||
    (pinyin.value&&meaning.value&&(existingId||!hosted))||
    (!cap('capSenses').classList.contains('hidden')&&!existingId))return;
  if(hosted&&!captureLookup?.hosted){
    for(const [id,value] of Object.entries(captureLookup?.autofilled||{})){
      if(cap(id).value===value)cap(id).value='';
    }
  }
  captureStopLookup();
  const controller=new AbortController();
  const lookup={controller,word:null,pending:true,hosted,autofilled:{}};
  captureLookup=lookup;
  lookup.done=captureFindMetadata(text,controller.signal,hosted).catch(()=>({words:[]})).then(({words,ambiguous})=>{
    if(captureLookup!==lookup||!captureMounted||!cap('capExisting')||cap('capExisting').value!==existingId)return;
    lookup.pending=false;
    if(ambiguous){
      captureReferences=words;
      cap('capReference').replaceChildren(new Option('Choose a dictionary match',''),...words.map((word,index)=>new Option(word.pinyin+' · '+word.meaning,String(index))));
      cap('capReferenceChoices').classList.toggle('hidden',!words.length);
      cap('capAttribution')?.classList.toggle('hidden',!words.some(word=>word.reference));
      cap('capLookup').textContent=words.length?'Multiple matches found. Choose a reading and meaning or enter your own.':'The shared dictionary has multiple matches. Enter the reading and meaning if known.';
    }else if(words.length){
      const word=words[0];
      const compatible=(!pinyin.value||AdminCore.pinyinKey(pinyin.value)===AdminCore.pinyinKey(word.pinyin))&&
        (!meaning.value||C.normalize(meaning.value).toLowerCase()===C.normalize(word.meaning).toLowerCase());
      if(compatible)captureUseMetadata(word);
    }
    captureUpdateSave();
    if(captureStep===3)captureShowMissingDetails();
  });
  captureUpdateSave();
}
function captureUseMetadata(word,chosen=false){
  const pinyin=cap('capPinyin'),meaning=cap('capMeaning');
  if(!chosen){
    if(!pinyin.value)captureLookup.autofilled.capPinyin=word.pinyin;
    if(!meaning.value)captureLookup.autofilled.capMeaning=word.meaning;
  }else captureLookup.autofilled={};
  pinyin.value ||= word.pinyin;
  meaning.value ||= word.meaning;
  if(word.reference){
    cap('capLookup').textContent='Reference dictionary match.';
    cap('capAttribution')?.classList.remove('hidden');
  }
  captureLookup.word=word;
  captureQueueDraft();
}
function captureChooseReference(){
  const value=cap('capReference').value;
  if(value==='')return;
  for(const id of ['capPinyin','capMeaning'])if(!cap(id).readOnly)cap(id).value='';
  captureUseMetadata(captureReferences[Number(value)],true);
  captureUpdateSave();
}
function captureShowMissingDetails(){
  if(!captureLookup?.pending&&cap('capKind').value!=='sentence'&&
    (!C.normalize(cap('capPinyin').value)||!C.normalize(cap('capMeaning').value)))cap('capWordEditor').open=true;
}
function captureUpdateSave(){
  const save=cap('capSave');
  if(!save)return;
  const text=captureSelection?.text||'';
  cap('capSelected').textContent=text?'Selected: '+text:'';
  cap('capSaveSelected').textContent=text;
  const pinyin=C.normalize(cap('capPinyin').value),meaning=C.normalize(cap('capMeaning').value);
  const awaiting=captureLookup?.pending&&(!pinyin||!meaning);
  const choices=cap('capReferenceChoices');
  const metadata=cap(captureStep===3?'capSaveMetadata':'capReviewMetadata');
  if(metadata.previousElementSibling!==choices)metadata.before(choices);
  const details=awaiting?'Looking up dictionary details…':cap('capKind').value==='sentence'?
    [pinyin,meaning].filter(Boolean).join(' · '):[pinyin||'Pinyin missing',meaning||'English meaning missing'].join(' · ');
  for(const id of ['capReviewMetadata','capSaveMetadata'])cap(id).textContent=text?details:'';
  if(text&&(captureLookup?.word?.reference||captureReferences.some(word=>word.reference))){
    const credit=document.createElement('small');
    credit.append(document.createElement('br'),...Array.from(cap('addWordAttribution').childNodes,node=>node.cloneNode(true)));
    metadata.append(credit);
  }
  save.textContent=cap('capLesson').value?'Save to lesson':'Save vocabulary';
  save.disabled=captureSaving||captureSession.busy||!captureSession.verified||!C.han(text)||!!cap('capLessonWarning').textContent;
  cap('capBack').disabled=captureSaving;
}
async function captureNewLesson(){
  const title=prompt('Name the lesson, for example Le Petit Prince 1');if(!C.normalize(title))return;
  try{const next=JSON.parse(JSON.stringify(db)),id=captureId();next.lessons.unshift({id,title:C.normalize(title),kind:'book',source:C.normalize(title),items:[]});captureCommit(next);const o=document.createElement('option');o.value=id;o.textContent=C.normalize(title);cap('capLesson').prepend(o);captureDestination=id;captureShowDestination();captureQueueDraft();captureMessage('Lesson created. Save the selected text into this lesson.');}catch(e){captureMessage('Lesson was not saved: '+e.message,true);}
}
function captureCommit(next){
  if(storageLoadError)throw Error('Existing saved data could not be read. Export or restore it before saving.');
  const current=localStorage.getItem(KEY);
  if(current!==storageBaseline)throw Error('The dictionary changed in another tab. Export your draft, then reload before saving.');
  // A single localStorage replacement is atomic: vocabulary, source and lesson links commit together.
  const json=JSON.stringify(next);localStorage.setItem(KEY,json);storageBaseline=json;db=next;persistLearning();
}
function captureCommitVocabulary(result, isNew, isPrivate){
  if(!isPrivate)DictionarySubmission.enqueue(result.next,result.target,isNew?"new":"lookup");
  commitLearning(result.next);
  dictionarySubmission.wake();
}
async function captureSave(){
  if(captureSaving||!captureSession.verified||!captureSelection)return;captureSaving=true;captureUpdateSave();
  try{
    const selection=captureSelection;
    if(captureLookup?.pending){
      captureMessage('Checking the dictionary before saving…');
      await captureLookup.done;
      if(!captureMounted||!captureSession.verified||captureSelection!==selection)return;
    }
    if(captureReferences.length&&!cap('capReference').value&&!C.normalize(cap('capPinyin').value)&&!C.normalize(cap('capMeaning').value)){
      cap('capReference').focus();
      throw Error('Choose a dictionary match or enter the reading and meaning');
    }
    captureCollect();
    const lessonId=captureDestination;
    const result=C.saveVocabulary(db,{verified:captureSession.verified,text:captureSelection.text,surface:captureSession.text,start:captureSelection.start,end:captureSelection.end,kind:cap('capKind').value,existingId:cap('capExisting').value,pinyin:cap('capPinyin').value,meaning:cap('capMeaning').value,meaningFr:cap('capMeaningFr').value,translation:cap('capTranslation').value,sourcePinyin:cap('capSourcePinyin').value,sourceTitle:cap('capSource').value,note:cap('capNote').value,lessonId,origin:captureOrigin},captureId);
    const metadata=captureLookup?.word;
    if(metadata?.id&&cap('capKind').value!=='sentence'&&!DictionarySubmission.canonicalId(result.target)&&
      C.normalize(result.target.pinyin)===C.normalize(metadata.pinyin)&&C.normalize(result.target.meaning)===C.normalize(metadata.meaning))
      result.target.centralDictionaryId=metadata.id;
    captureCommitVocabulary(result,!result.existed&&!DictionarySubmission.canonicalId(result.target),cap('capKind').value==='sentence');
    const lesson=db.lessons.find(l=>l.id===lessonId),target=result.target;
    if(lesson)try{localStorage.setItem(captureLessonPreference,lesson.id);}catch{/* The vocabulary save already succeeded. */}
    const status=dictionaryStates()(target);
    const clarification=status==='clarification'&&cap('capKind').value!=='sentence'&&(!target.pinyin||!target.meaning)?' Add pinyin and an English meaning in My Words to make it eligible for dictionary review.':'';
    captureMessage((result.existed?'Updated existing entry. ':'Saved new entry. ')+target.simplified+' · '+(target.pinyin||'pinyin missing')+' · '+(target.meaning||'English meaning missing')+' — '+(lesson?'saved to lesson: '+lesson.title:'saved to Dictionary only (no lesson selected)')+'. Saved on this device. '+dictionaryLabels[status]+'.'+clarification);
    const button=document.createElement('button');button.textContent='Open saved entry';button.onclick=()=>openDictionaryEntry(target.id);
    const review=document.createElement('button');review.textContent='Open My Words';review.onclick=()=>{study=null;dictionaryFilter=dictionaryStates()(entry(target.id)||target);select('library');};cap('capSaved').replaceChildren(button,review);
    if(lesson){
      const view=document.createElement('button');
      view.id='capBackToLesson';view.textContent='View lesson';view.onclick=()=>captureBackToLesson(lesson.id);
      cap('capSaved').append(view);
    }
    const another=document.createElement('button');another.className='primary';another.textContent='Capture another word';
    another.onclick=()=>{captureReset();captureShowStep(1,true);};
    cap('capSaved').append(another);
    if(captureStep===3){
      cap('capSaveForm').classList.add('hidden');
      cap('capSavePanel').querySelector('h2').focus({preventScroll:true});
    }
    await capturePersistDraft().catch(()=>{});
  }catch(e){
    captureShowDestination();
    captureMessage('Not saved: '+e.message.replace(/\.$/,'')+'. Your corrected text is still here.',true);
    captureQueueDraft();
  }
  finally{captureSaving=false;captureUpdateSave();}
}
function captureExport(){
  captureCollect();const data={format:'myCello-backup',version:1,exportedAt:new Date().toISOString(),database:db,captureDraft:{text:captureSession.text,verified:captureSession.verified,selection:captureSelection,form:captureForm}};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='myCello-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function captureImport(file, isCurrent = () => true) {
  if (!file) return;
  const text = await file.text();
  if (!isCurrent()) return;
  const backup = JSON.parse(text);
  if (backup?.format === 'myCello-vocabulary-bundle') {
    captureImportBundle(backup);
    return 'Vocabulary and lessons imported. Existing learning progress preserved; new words enter SRS after three successful lesson passes.';
  }
  if (backup?.format !== 'myCello-backup' || backup.version !== 1) throw Error('Unsupported backup format.');
  const next = LearningStats.restore(C.validateDB(backup.database));
  if (!confirm('Restore this backup and replace the dictionary on this device? Export your current data first if you want to keep it.')) return;
  // Retain the previous bytes before an explicitly requested restore.
  const previous = localStorage.getItem(KEY);
  if (previous) localStorage.setItem(KEY + '-before-restore', previous);
  const json = JSON.stringify(next);
  localStorage.setItem(KEY, json);
  storageLoadError = null;
  storageBaseline = json;
  db = next;
  dictionarySubmission.reset();
  persistLearning();
  captureCollect();
  return previous ? 'Backup restored. Previous data was retained on this device.' : 'Backup restored on this device.';
}
function captureLeave(){
  if(!captureMounted)return;captureSuspend();captureMounted=false;captureStopLookup();capturePreviewEpoch++;
  if(capturePhotoURL)URL.revokeObjectURL(capturePhotoURL);if(captureCropURL)URL.revokeObjectURL(captureCropURL);capturePhotoURL='';captureCropURL='';captureCropBlob=null;
}
function captureSuspend(){
  if(!captureMounted)return;
  capturePersistDraft();
  captureStopCamera();
  if(captureSession.busy)captureCancel();
  else captureStopWorker();
}
window.addEventListener('pagehide',captureSuspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden)captureSuspend();});




function captureImportBundle(bundle){
  if(bundle.version!==1||!Array.isArray(bundle.entries)||!Array.isArray(bundle.lessons))throw Error('Unsupported vocabulary bundle.');
  const next=JSON.parse(JSON.stringify(db)),mapping=new Map();
  for(const incoming of bundle.entries){
    if(!incoming.id||!C.normalize(incoming.simplified)||!C.normalize(incoming.pinyin)||!C.normalize(incoming.meaning))throw Error('Incomplete bundle entry.');
    const matches=next.entries.filter(e=>C.normalize(e.simplified)===C.normalize(incoming.simplified)&&AdminCore.pinyinKey(e.pinyin)===AdminCore.pinyinKey(incoming.pinyin)&&C.normalize(e.meaning)===C.normalize(incoming.meaning));
    const target=matches[0];
    if(target){mapping.set(incoming.id,target.id);continue;}
    if(next.entries.some(e=>e.id===incoming.id))throw Error('Bundle ID conflicts with a different existing word.');
    next.entries.push({...incoming,status:'new',srsEligible:false});mapping.set(incoming.id,incoming.id);
  }
  for(const lesson of bundle.lessons){if(!lesson.id||!lesson.title||!Array.isArray(lesson.items)||lesson.items.some(id=>!mapping.has(id)))throw Error('Invalid bundle lesson.');const items=lesson.items.map(id=>mapping.get(id)),existing=next.lessons.find(l=>l.id===lesson.id);if(existing){if(existing.title!==lesson.title)throw Error('Lesson ID conflict.');existing.items=[...new Set([...existing.items,...items])];}else next.lessons.push({...lesson,items});}
  C.validateDB(next);commitLearning(next);
}
