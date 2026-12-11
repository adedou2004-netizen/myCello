// Personal palaces travel with the existing learning backup.
const homePalace = {id:"home",name:"Home",image:"",pins:[]};
const palaceImageType = /^image\/(png|jpeg|webp)$/i;
let palaceDrafts = null, palaceBase = null, palaceRoomId = "home";
let palacePinId = null, palacePlacement = null;
let palaceImport = null;

function savedPalaces(){
  return Array.isArray(db.memoryPalaces) ? db.memoryPalaces : [];
}

function palaceRooms(){
  const rooms = palaceDrafts || savedPalaces();
  return rooms.some(room => room.id === homePalace.id) ? rooms : [homePalace, ...rooms];
}

function editPalaceRooms(){
  if(!palaceDrafts){
    palaceBase = JSON.stringify(savedPalaces());
    palaceDrafts = JSON.parse(JSON.stringify(palaceRooms()));
  }
  return palaceDrafts;
}

function showPalace(id){
  palaceRoomId = id;
  palacePinId = null;
  palacePlacement = null;
  renderPalaces();
}

function renderPalaces(message = ""){
  palacePlacement = null;
  const rooms = palaceRooms();
  const room = rooms.find(item => item.id === palaceRoomId) || rooms[0];
  palaceRoomId = room.id;
  const image = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(room.image) ? room.image : "";
  const pin = room.pins.find(item => item.id === palacePinId);
  $("#app").innerHTML = `<div class="palace-toolbar">
    <select id="palacePicker" aria-label="Memory palace">${rooms.map(item => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>`).join("")}</select>
    <button id="palaceNew" type="button">＋ New</button>
  </div>
  <div class="palace-actions">
    <button id="palaceAdd" type="button" ${image ? "" : "disabled"}>⊕ Add</button>
    <button id="palaceMove" type="button" aria-pressed="false" ${pin ? "" : "disabled"}>✥ Move</button>
    <button id="palaceRemove" type="button" ${pin ? "" : "disabled"}>Remove</button>
  </div>
  <button id="palaceSave" class="palace-save" type="button" ${palaceDrafts ? "" : "disabled"}>Save Palace</button>
  ${image ? `<div id="palaceScene" class="palace-scene" aria-label="Palace photo" tabindex="-1">
    <img id="palacePhoto" src="${image}" alt="${escapeHTML(room.name)}">
    <div class="palace-overlay">${room.pins.map(item => palacePinButton(item)).join("")}</div>
  </div>` : `<div class="card palace-empty">
    <p>${localCardServer && room.id === "home" ? "Load the Home photo from Supabase or choose a photo from this device." : "Choose a photo for this palace."}</p>
    <button id="palaceChoose" type="button">Choose photo</button>
    ${localCardServer && room.id === "home" ? '<button id="palaceLoadHome" type="button">Load Home from Supabase</button>' : ""}
  </div>`}
  <p id="palaceStatus" class="muted" role="status">${escapeHTML(message || (palaceDrafts ? "Unsaved changes" : ""))}</p><div id="palaceCard"></div>`;
  $("#palacePicker").value = room.id;
  $("#palacePicker").onchange = event => {showPalace(event.target.value);$("#palacePicker").focus()};
  $("#palaceNew").onclick = () => openPalacePhotoDialog();
  $("#palaceAdd").onclick = () => openPalacePinDialog();
  $("#palaceMove").onclick = () => {
    if(palacePlacement?.pinId) cancelPalacePlacement();
    else startPalacePlacement({pinId:palacePinId}, "Tap a new spot or drag the highlighted pin. Arrow keys and Enter also work.");
  };
  $("#palaceRemove").onclick = () => {
    const target = editPalaceRooms().find(item => item.id === room.id);
    target.pins = target.pins.filter(item => item.id !== palacePinId);
    $("#palaceScene [aria-pressed='true']")?.remove();
    $("#palaceCard").replaceChildren();
    palacePinId = null;
    finishPalacePlacement();
    $("#palaceMove").disabled = $("#palaceRemove").disabled = true;
    $("#palaceSave").disabled = false;
    $("#palaceStatus").textContent = "Pin removed. Save Palace to keep the change.";
    $("#palaceAdd").focus({preventScroll:true});
  };
  $("#palaceSave").onclick = savePalaceRooms;
  if(image){
    const scene = $("#palaceScene");
    let drag = null, ignoreDragClick = false;
    const pointAtPointer = event => {
      const rect = scene.getBoundingClientRect();
      if(!rect.width || !rect.height) return null;
      return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};
    };
    scene.onpointerdown = event => {
      ignoreDragClick = false;
      const button = event.target.closest("[data-pin]");
      if(!button || button.dataset.pin !== palacePlacement?.pinId || !event.isPrimary || event.button !== 0) return;
      drag = {pointerId:event.pointerId,startX:event.clientX,startY:event.clientY};
      scene.setPointerCapture(event.pointerId);
    };
    const dragPoint = event => {
      if(!palacePlacement || !drag || drag.pointerId !== event.pointerId ||
        Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<5) return null;
      return pointAtPointer(event);
    };
    scene.onpointermove = event => {
      const point = dragPoint(event);
      if(point) showPalacePosition(point);
    };
    scene.onpointerup = event => {
      const point = dragPoint(event);
      if(drag?.pointerId!==event.pointerId) return;
      drag = null;
      ignoreDragClick = true;
      if(point) placePalacePin(point.x,point.y);
    };
    scene.onpointercancel = () => {
      drag = null;
      if(palacePlacement) showPalacePosition(palacePlacement);
    };
    $("#palacePhoto").onerror = () => {
      $("#palaceStatus").textContent = "This photo could not be opened.";
      $("#palaceAdd").disabled = true;
    };
    scene.onclick = event => {
      if(ignoreDragClick){ignoreDragClick=false;return}
      const button = event.target.closest("[data-pin]");
      if(palacePlacement){
        if(button?.dataset.pin===palacePlacement.pinId && palacePlacement.pinId) return;
        const point = pointAtPointer(event);
        if(point) placePalacePin(point.x,point.y);
      }else if(button){
        palacePinId = button.dataset.pin;
        scene.querySelectorAll("[data-pin]").forEach(item => item.setAttribute("aria-pressed",String(item === button)));
        $("#palaceMove").disabled = $("#palaceRemove").disabled = false;
        showPalaceCard(palaceRooms().find(item => item.id === palaceRoomId).pins.find(item => item.id === palacePinId));
      }
    };
    scene.onkeydown = handlePalacePlacementKeys;
  }else{
    $("#palaceChoose").onclick = () => openPalacePhotoDialog(room);
    if($("#palaceLoadHome")) $("#palaceLoadHome").onclick = loadHomePalace;
  }
}

function palaceCoordinate(value){
  return Number.isFinite(value) ? Math.min(1,Math.max(0,value)) : .5;
}

function savePalaceRooms(){
  if(!palaceDrafts) return;
  try{
    if(palaceBase !== JSON.stringify(savedPalaces())) throw Error("The saved palaces changed. Reload before editing them again.");
    captureCommit({...db,memoryPalaces:palaceDrafts.filter(room => room.image)});
    palaceDrafts = palaceBase = null;
    $("#palaceSave").disabled = true;
    $("#palaceStatus").textContent = "Palace saved on this device.";
  }catch(error){
    $("#palaceStatus").textContent = "Palace not saved. " + (error.name === "QuotaExceededError" ? "This device’s storage is full." : error.message);
  }
}

function palaceDataURL(blob){
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Could not read this photo."));
    reader.readAsDataURL(blob);
  });
}

async function preparePalacePhoto(blob){
  if(!blob?.size || !palaceImageType.test(blob.type)) throw Error("Choose a JPEG, PNG, or WebP photo.");
  const url = await palaceDataURL(blob);
  const image = new Image();
  image.src = url;
  await image.decode().catch(() => {throw Error("This photo could not be opened.")});
  if(blob.size <= 420000) return url;
  const size = Math.min(1,1200 / Math.max(image.naturalWidth,image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1,Math.round(image.naturalWidth*size));
  canvas.height = Math.max(1,Math.round(image.naturalHeight*size));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/jpeg",.78);
}

function putPalacePhoto(id,name,image){
  const rooms = editPalaceRooms();
  const room = rooms.find(item => item.id === id);
  if(room) Object.assign(room,{name,image});
  else rooms.push({id,name,image,pins:[]});
  showPalace(id);
}

const palaceStorage = SUPABASE_URL + "/storage/v1";
const palaceGalleryPath = "/api/learner-palace-gallery";
const palaceTemplateName = /^templates\/[^/\\:\x00]+\.(?:webp|png|jpe?g)$/i;

async function listPalacePhotos(){
  if(localCardServer){
    const response = await fetch(palaceGalleryPath,{signal:AbortSignal.timeout(22000)});
    if(!response.ok) throw Error("Could not open the local Supabase gallery.");
    return response.json();
  }
  const photos = new Set();
  for(let offset=0;;offset+=100){
    const response = await fetch(palaceStorage+"/object/list/memory_palaces",{
      method:"POST",
      headers:{apikey:SUPABASE_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({prefix:"templates",limit:100,offset,sortBy:{column:"name",order:"asc"}}),
      signal:AbortSignal.timeout(15000)
    });
    if(!response.ok) throw Error("Could not open the Supabase template gallery.");
    const page = await response.json();
    if(!Array.isArray(page)) throw Error("Supabase did not return a photo list.");
    for(const item of page){
      if(!item?.id||typeof item.name!=="string")continue;
      const name = "templates/"+item.name;
      if(palaceTemplateName.test(name))photos.add(name);
    }
    if(page.length<100) return [...photos];
  }
}

function palaceSignedURL(value){
  let url;
  try{url = new URL(value.trim())}catch{}
  if(!url || url.origin!==SUPABASE_URL || url.username || url.password ||
    !url.pathname.startsWith("/storage/v1/object/sign/memory_palaces/") || !url.searchParams.get("token")){
    throw Error("Paste a signed link for a photo in the memory_palaces bucket.");
  }
  return url.href;
}

async function fetchPalacePhoto(value,signed=false){
  let url;
  if(signed) url = palaceSignedURL(value);
  else if(localCardServer) url = palaceGalleryPath+"?"+new URLSearchParams({image:value});
  else {
    if(!palaceTemplateName.test(value)) throw Error("Choose a photo from the Supabase gallery.");
    url = palaceStorage+"/object/authenticated/memory_palaces/"+value.split("/").map(encodeURIComponent).join("/");
  }
  const response = await fetch(url,{
    headers:!signed&&!localCardServer ? {apikey:SUPABASE_KEY} : {},
    signal:AbortSignal.timeout(22000),
    redirect:"error",
    referrerPolicy:"no-referrer"
  });
  if(!response.ok) throw Error(signed ? "That photo link could not be opened. Check whether it has expired." : "Could not load that Supabase photo.");
  return preparePalacePhoto(await response.blob());
}

function openPalacePhotoDialog(room){
  const dialog = $("#palacePhotoDialog"), form = $("#palacePhotoForm");
  const source = $("#palacePhotoSource"), choices = $("#palaceGalleryPhoto");
  const status = $("#palaceGalleryStatus"), preview = $("#palaceGalleryPreview"), submit = $("#palacePhotoSubmit");
  form.reset();
  $("#palacePhotoError").textContent = "";
  $("#palacePhotoTitle").textContent = room ? "Set palace photo" : "New memory palace";
  $("#palaceName").value = room?.name || "";
  submit.disabled = source.disabled = choices.disabled = false;
  const job = palaceImport = {};
  const current = () => palaceImport===job && dialog.open && tab==="palaces";
  const galleryOpen = () => current() && source.value==="gallery";
  let inventory, selection, galleryRevision = 0;
  function clearPhotoPreview(){
    selection = null;
    preview.classList.add("hidden");
    preview.removeAttribute("src");
    preview.alt = "";
  }
  function updatePhotoPreview(){
    clearPhotoPreview();
    submit.disabled = !choices.value;
    if(!choices.value){
      status.textContent = "";
      return;
    }
    const photo = selection = {name:choices.value,image:fetchPalacePhoto(choices.value)};
    status.textContent = "Loading preview…";
    photo.image.then(image=>{
      if(!galleryOpen() || selection!==photo) return;
      preview.src = image;
      preview.alt = choices.selectedOptions[0].textContent;
      preview.classList.remove("hidden");
      status.textContent = "";
    },error=>{
      if(!galleryOpen() || selection!==photo) return;
      selection = null;
      status.textContent = error.message;
    });
  }
  async function updatePhotoSource(){
    const revision = ++galleryRevision;
    $("#palacePhotoError").textContent = "";
    clearPhotoPreview();
    $("#palaceDevicePhoto").classList.toggle("hidden",source.value!=="device");
    $("#palaceGallery").classList.toggle("hidden",source.value!=="gallery");
    $("#palaceSignedPhoto").classList.toggle("hidden",source.value!=="signed");
    $("#palaceFile").disabled = source.value!=="device";
    $("#palaceSignedURL").disabled = source.value!=="signed";
    submit.disabled = choices.disabled = source.value==="gallery";
    if(source.value!=="gallery") return;
    choices.replaceChildren(new Option("Choose a photo",""));
    status.textContent = "Loading Supabase photos…";
    const request = inventory ||= listPalacePhotos();
    try{
      const photos = await request;
      if(!galleryOpen() || galleryRevision!==revision) return;
      choices.replaceChildren(new Option("Choose a photo",""),...photos.map(path=>{
        const label = path.split("/").at(-1).replace(/\.[^.]+$/,"").replace(/[_-]+/g," ");
        return new Option(label[0]?.toUpperCase()+label.slice(1),path);
      }));
      choices.disabled = photos.length===0;
      status.textContent = photos.length ? "" : "No shared templates are available. You can choose a device photo or use a signed Supabase link.";
    }catch(error){
      if(inventory===request)inventory = null;
      if(galleryOpen() && galleryRevision===revision) status.textContent = error.message;
    }
  }
  source.onchange = updatePhotoSource;
  choices.onchange = updatePhotoPreview;
  void updatePhotoSource();
  form.onsubmit = async event => {
    event.preventDefault();
    const name = $("#palaceName").value.trim();
    submit.disabled = source.disabled = choices.disabled = true;
    try{
      if(!name) throw Error("Enter a name for this palace.");
      let image;
      if(source.value==="gallery"){
        if(!choices.value) throw Error("Choose a Supabase photo.");
        image = await (selection?.name===choices.value ? selection.image : fetchPalacePhoto(choices.value));
      }else if(source.value==="signed"){
        image = await fetchPalacePhoto($("#palaceSignedURL").value,true);
      }else image = await preparePalacePhoto($("#palaceFile").files[0]);
      if(!current()) return;
      dialog.close();
      putPalacePhoto(room?.id || captureId(),name,image);
      $("#palaceAdd").focus();
    }catch(error){
      if(!current()) return;
      $("#palacePhotoError").textContent = error.message;
      source.disabled = false;
      choices.disabled = source.value==="gallery" && choices.options.length<2;
      submit.disabled = source.value==="gallery" && !choices.value;
    }
  };
  dialog.showModal();
}

async function loadHomePalace(){
  const button = $("#palaceLoadHome"), status = $("#palaceStatus");
  button.disabled = true;
  status.textContent = "Loading Home…";
  try{
    const response = await fetch("/api/learner-palace-home",{signal:AbortSignal.timeout(22000)});
    if(!response.ok) throw Error("Could not load Home from the local Supabase connection. You can choose the photo instead.");
    const image = await preparePalacePhoto(await response.blob());
    if(button.isConnected) putPalacePhoto(homePalace.id,homePalace.name,image);
  }catch(error){
    if(!button.isConnected) return;
    status.textContent = error.message;
    button.disabled = false;
  }
}

function openPalacePinDialog(){
  const dialog = $("#palacePinDialog"), search = $("#palaceWordSearch"), results = $("#palaceWordResults");
  const words = [...db.entries,...courseEntries.filter(word => !db.entries.some(item => item.id === word.id))];
  const searchable = words.map(word => ({word,hanzi:word.simplified,traditional_hanzi:word.traditional,pinyin:word.pinyin,meaning_en:word.meaning}));
  const available = `${words.length} ${words.length===1 ? "word" : "words"} available`;
  function updateResults(){
    const query = search.value.trim();
    const key = query && AdminCore.pinyinKey(query);
    const matching = new Set(AdminCore.search(searchable,query));
    const matches = searchable.filter(item => matching.has(item) || (key && AdminCore.pinyinKey(item.pinyin) === key));
    const count = matches.length;
    $("#palaceWordCount").textContent = query ? `${count} ${count===1 ? "match" : "matches"} · ${available}` : available;
    results.replaceChildren(...matches.map(({word}) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = [word.simplified,word.pinyin,word.meaning].filter(Boolean).join(" · ");
      button.onclick = () => {
        dialog.close();
        const wordId = entry(word.id) ? word.id : "course:" + word.id.slice(1);
        startPalacePlacement({wordId}, "Tap a spot on the photo or use the arrow keys, then press Enter.");
      };
      return button;
    }));
    results.scrollTop = 0;
    if(!results.childElementCount) results.textContent = "No matching words.";
  }
  search.value = "";
  search.oninput = updateResults;
  updateResults();
  dialog.showModal();
  search.focus();
}

function palacePinButton(item){
  const word = entry(item.wordId);
  const text = word?.simplified || "？";
  return `<button type="button" class="palace-pin" data-pin="${escapeHTML(item.id)}" aria-pressed="${item.id===palacePinId}" aria-label="${escapeHTML([text,word?.pinyin].filter(Boolean).join(" "))}" style="--x:${palaceCoordinate(item.x)*100}cqw;--y:${palaceCoordinate(item.y)*100}cqh"><span lang="zh-Hans">${escapeHTML(text)}</span></button>`;
}

function startPalacePlacement(details,message){
  const scene = $("#palaceScene");
  const room = palaceRooms().find(item => item.id === palaceRoomId);
  const pin = room.pins.find(item => item.id === details.pinId);
  palacePlacement = {...details,x:pin?.x ?? .5,y:pin?.y ?? .5};
  $("#palaceStatus").textContent = message;
  if(pin) $("#palaceMove").setAttribute("aria-pressed","true");
  scene.querySelector(".palace-position")?.remove();
  const marker = document.createElement("span");
  marker.className = "palace-position";
  marker.setAttribute("aria-hidden","true");
  scene.querySelector(".palace-overlay").append(marker);
  showPalacePosition(palacePlacement);
  scene.focus({preventScroll:true});
}

function finishPalacePlacement(){
  palacePlacement = null;
  $("#palaceScene .palace-position")?.remove();
  $("#palaceMove").setAttribute("aria-pressed","false");
}

function cancelPalacePlacement(){
  const moving = Boolean(palacePlacement?.pinId);
  finishPalacePlacement();
  $("#palaceStatus").textContent = palaceDrafts ? "Unsaved changes" : "";
  $(moving ? "#palaceMove" : "#palaceAdd").focus({preventScroll:true});
}

function setPalacePosition(element,{x,y}){
  element.style.setProperty("--x",palaceCoordinate(x)*100+"cqw");
  element.style.setProperty("--y",palaceCoordinate(y)*100+"cqh");
}

function showPalacePosition(point){
  setPalacePosition($("#palaceScene .palace-position"),point);
}

function handlePalacePlacementKeys(event){
  if(!palacePlacement || event.target !== event.currentTarget) return;
  const move = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
  if(move){
    event.preventDefault();
    palacePlacement.x = palaceCoordinate(palacePlacement.x + move[0]*.025);
    palacePlacement.y = palaceCoordinate(palacePlacement.y + move[1]*.025);
    showPalacePosition(palacePlacement);
  }else if(event.key === "Enter"){
    event.preventDefault();
    placePalacePin(palacePlacement.x,palacePlacement.y);
  }else if(event.key === "Escape"){
    event.preventDefault();
    cancelPalacePlacement();
  }
}

function placePalacePin(x,y){
  const scene = $("#palaceScene");
  const room = editPalaceRooms().find(item => item.id === palaceRoomId);
  const moving = room.pins.find(item => item.id === palacePlacement.pinId);
  const position = {x:palaceCoordinate(x),y:palaceCoordinate(y)};
  if(moving){
    Object.assign(moving,position);
    setPalacePosition(scene.querySelector('[aria-pressed="true"]'),position);
  }else{
    const pin = {id:captureId(),wordId:palacePlacement.wordId,...position};
    room.pins.push(pin);
    palacePinId = pin.id;
    scene.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
    scene.querySelector(".palace-overlay").insertAdjacentHTML("beforeend",palacePinButton(pin));
    $("#palaceCard").replaceChildren();
  }
  finishPalacePlacement();
  $("#palaceMove").disabled = $("#palaceRemove").disabled = $("#palaceSave").disabled = false;
  $("#palaceStatus").textContent = "Save Palace to keep the pin position.";
  scene.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}

function showPalaceCard(pin){
  const host = $("#palaceCard"), word = entry(pin.wordId);
  if(!word){
    host.textContent = "This word is no longer in your dictionary.";
    return;
  }
  const example = examplesFor(word.id)[0];
  host.innerHTML = `<section class="palace-card" aria-label="Vocabulary card">
    <div class="palace-card-heading"><strong>Vocabulary card</strong><button type="button" aria-label="Close vocabulary card">×</button></div>
    <div class="palace-word"><strong lang="zh-Hans">${escapeHTML(word.simplified)}</strong>
    <div><b lang="zh-Latn">${escapeHTML(word.pinyin || "")}</b><p>${escapeHTML([word.meaning,word.meaning_fr].filter(Boolean).join(" · "))}</p></div></div>
    <img class="palace-card-image hidden" alt="">
    <p class="palace-card-note"></p><p class="palace-card-status muted" role="status"></p>
    ${example ? `<div class="palace-example"><strong>Example</strong><br><span lang="zh-Hans">${escapeHTML(example.surface)}</span><br>${escapeHTML(example.pinyin || "")}<br>${escapeHTML(example.meaning || "")}</div>` : ""}
  </section>`;
  const panel = host.firstElementChild;
  panel.querySelector("button").onclick = () => {
    host.replaceChildren();
    const button = $("#palaceScene [aria-pressed='true']");
    if(palacePlacement) finishPalacePlacement();
    button?.setAttribute("aria-pressed","false");
    palacePinId = null;
    $("#palaceMove").disabled = $("#palaceRemove").disabled = true;
    button?.focus({preventScroll:true});
  };
  void openVocabularyCard(word,panel);
}

$("#palacePhotoCancel").onclick = () => {palaceImport = null;$("#palacePhotoDialog").close()};
$("#palacePhotoDialog").addEventListener("close",()=>{$("#palaceSignedURL").value=""});
$("#palacePinCancel").onclick = () => $("#palacePinDialog").close();
