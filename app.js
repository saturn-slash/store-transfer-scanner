'use strict';
const $=id=>document.getElementById(id);
const KEY='stockPickOfflineBatchV1';
let scanner=null,parts=new Map(),expected=0,batchId='',store='',createdAt='',expiry='',signature='',manifestItems=[],selectionCodes=[],selectionIndex=0,batchDone=false;
function show(id){['home','pick','output'].forEach(x=>$(x).classList.toggle('hidden',x!==id));}
function setStatus(s){$('scanStatus').textContent=s;}
function saveBatch(){localStorage.setItem(KEY,JSON.stringify({batchId,store,createdAt,expiry,signature,items:manifestItems}));renderSaved();}
function loadSaved(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&v.batchId){batchId=v.batchId;store=v.store;createdAt=v.createdAt||'';expiry=v.expiry;signature=v.signature;manifestItems=v.items||[];renderSaved();return true;}}catch(e){}return false;}
function formatBatchDate(v){if(!v)return 'Date unavailable';const d=new Date(v);return Number.isNaN(d.getTime())?'Date unavailable':d.toLocaleString();}
function renderSaved(){if(!manifestItems.length)return;$('savedArea').classList.remove('hidden');$('savedSummary').textContent=`${store} · ${manifestItems.length} item code(s) · Batch ${batchId} · Created ${formatBatchDate(createdAt)} · Expires ${expiry?new Date(expiry).toLocaleString():'—'}`;}
function updateNet(){const on=navigator.onLine;$('netState').textContent=on?'Online':'Offline ready';$('netState').className='pill '+(on?'online':'offline');}
window.addEventListener('online',updateNet);window.addEventListener('offline',updateNet);
async function startScanner(){if(!window.Html5Qrcode){setStatus('Scanner library is not cached. Open the app once while online, then retry.');return;}$('scanArea').classList.remove('hidden');$('scanBatchBtn').classList.add('hidden');try{scanner=new Html5Qrcode('batchReader');await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:260,height:260}},onBatchQr,()=>{});setStatus('Phone camera ready. Scan each ADMIN batch QR code from the administrator.');}catch(e){scanner=null;setStatus('Camera could not start: '+e.message+'. Allow camera access in Android settings.');}}
async function stopScanner(){if(scanner){try{await scanner.stop();}catch(e){}try{await scanner.clear();}catch(e){}scanner=null;}$('scanArea').classList.add('hidden');$('scanBatchBtn').classList.remove('hidden');}
function onBatchQr(raw){
 if(batchDone)return;
 let p;try{p=JSON.parse(raw);}catch(e){setStatus('Wrong QR. This is the phone app: scan an ADMIN batch QR from the administrator, not a phone selection QR.');return;}
 // Current BatchCode.gs compact payload: {v:1,b:batchId,s:store,c:createdAt,x:expiryEpoch,i:[[code,'S',[serials],ages] | [code,'Q',qty]]}
 if(p&&p.v===1&&p.b&&p.s&&Array.isArray(p.i)){
  if(batchId&&batchId!==p.b){setStatus('A different batch is already being scanned. Clear current data first.');return;}
  const converted=[];
  for(const row of p.i){
   if(!Array.isArray(row)||row.length<3){setStatus('Batch QR contains an invalid item.');return;}
   const itemCode=String(row[0]||'');
   if(row[1]==='Q')converted.push({itemCode,kind:'furniture',quantity:Number(row[2])||0});
   else if(row[1]==='S'&&Array.isArray(row[2]))converted.push({itemCode,kind:'serial',serials:row[2].map(String)});
   else{setStatus('Batch QR contains an unsupported item type.');return;}
  }
  batchId=String(p.b);store=String(p.s);createdAt=p.c||'';expiry=p.x?new Date(Number(p.x)*1000).toISOString():'';
  manifestItems=converted;batchDone=true;saveBatch();stopScanner();setStatus('Complete batch received and saved on this phone.');show('home');return;
 }
 // Legacy multi-part QR support for previously issued batches.
 if(p.type!=='batch'||p.v!==1||!p.batchId||!p.signature||!Array.isArray(p.items)||!Number(p.part)||!Number(p.parts)||p.part>p.parts){setStatus('QR format is not a batch payload.');return;}
 if(batchId&&batchId!==p.batchId){setStatus('A different batch is already being scanned. Clear current data first.');return;}
 if(signature&&signature!==p.signature){setStatus('Signature mismatch between QR parts.');return;}
 if(expected&&expected!==Number(p.parts)){setStatus('QR part count mismatch.');return;}
 if(store&&store!==p.store){setStatus('Store mismatch between QR parts.');return;}
 if(createdAt&&p.createdAt&&createdAt!==p.createdAt){setStatus('Creation date mismatch between QR parts.');return;}
 batchId=p.batchId;store=p.store;createdAt=p.createdAt||createdAt;expiry=p.expiresAt;signature=p.signature;expected=Number(p.parts);
 if(!parts.has(Number(p.part))){parts.set(Number(p.part),p.items);setStatus(`Received QR ${parts.size} of ${expected}. Scan the next code.`);navigator.vibrate?.(45);}else setStatus(`QR ${p.part} already received. Continue with another part.`);
 if(parts.size===expected){const merged=new Map();for(let i=1;i<=expected;i++){if(!parts.has(i)){setStatus(`Missing QR part ${i}.`);return;}for(const it of parts.get(i)){if(!merged.has(it.itemCode))merged.set(it.itemCode,it.kind==='serial'?{itemCode:it.itemCode,kind:'serial',serials:[]}:{...it});const dst=merged.get(it.itemCode);if(it.serials)dst.serials.push(...it.serials);}}manifestItems=[...merged.values()];batchDone=true;saveBatch();stopScanner();setStatus('Complete batch received and saved on this phone.');show('home');}
}
function clearBatch(){if(!confirm('Clear the saved batch from this phone?'))return;localStorage.removeItem(KEY);batchId='';store='';createdAt='';expiry='';signature='';manifestItems=[];parts.clear();expected=0;batchDone=false;$('savedArea').classList.add('hidden');}
function openPick(){if(!manifestItems.length){alert('Scan the batch QR codes first.');return;}$('pickStore').textContent=`Store: ${store} · Batch ${batchId} · Created ${formatBatchDate(createdAt)}`;$('pickItems').innerHTML=manifestItems.map((it,i)=>{
 if(it.kind==='furniture')return `<article class="item" data-index="${i}" data-kind="furniture"><div class="itemhead"><b class="itemname">${esc(it.itemCode)}</b><span class="muted">Furniture</span></div><div class="qty"><label>Quantity</label><input type="number" min="1" max="${Number(it.quantity)}" value="${Number(it.quantity)}" data-qty><small>Available in batch: ${Number(it.quantity)}</small></div></article>`;
 return `<article class="item" data-index="${i}" data-kind="serial"><div class="itemhead"><b class="itemname">${esc(it.itemCode)}</b><span class="muted">${it.serials.length} offered</span></div><div class="unitlist">${it.serials.map(sn=>`<label class="unit"><input type="checkbox" data-serial="${esc(sn)}"><span>${esc(sn)}<small>Unit in signed batch</small></span></label>`).join('')}</div><p class="muted selectedCount">0 selected</p></article>`;
 }).join('');$('pickItems').querySelectorAll('input[data-serial]').forEach(x=>x.addEventListener('change',e=>{const card=e.target.closest('.item');card.querySelector('.selectedCount').textContent=card.querySelectorAll('input[data-serial]:checked').length+' selected';}));show('pick');}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function makePicks(){const out=[];let ok=true;document.querySelectorAll('#pickItems .item').forEach(card=>{const it=manifestItems[Number(card.dataset.index)];if(it.kind==='furniture'){const q=Number(card.querySelector('[data-qty]').value);if(!Number.isInteger(q)||q<1||q>Number(it.quantity))ok=false;out.push({itemCode:it.itemCode,quantity:q});}else{const serials=[...card.querySelectorAll('input[data-serial]:checked')].map(x=>x.dataset.serial);if(!serials.length)ok=false;out.push({itemCode:it.itemCode,serials});}});if(!ok)throw Error('Select at least one serial or a valid furniture quantity for every item code.');return out;}
function splitSelection(picks){
 // Current BatchCode.gs receiveSelection schema: {b: batchId, p: {itemCode: [serial indexes] | quantity}}
 const payload={b:batchId,p:{}};
 for(const pick of picks){
  const source=manifestItems.find(x=>x.itemCode===pick.itemCode);
  if(!source)throw Error('Item code is missing from the saved batch: '+pick.itemCode);
  if(source.kind==='furniture')payload.p[pick.itemCode]=Number(pick.quantity);
  else{
   const indexes=[];
   for(const sn of pick.serials){const index=source.serials.indexOf(sn);if(index<0)throw Error('A selected serial is not in the saved batch: '+sn);indexes.push(index);}
   payload.p[pick.itemCode]=indexes;
  }
 }
 const qr=JSON.stringify(payload);
 if(qr.length>2800)throw Error('This selection is too large for one QR code. Reduce the selected serials and try again.');
 return [qr];
}
function makeSelection(){try{const picks=makePicks();selectionCodes=splitSelection(picks);selectionIndex=0;renderSelectionQr();show('output');$('outputStatus').textContent='Selection is saved on this phone. No internet is required.';}catch(e){$('pickMessage').textContent=e.message;}}
function renderSelectionQr(){const wrap=$('selectionQr');wrap.innerHTML='';if(!window.QRCode){$('outputStatus').textContent='QR generator not available offline. Reopen the app while online once.';return;}new QRCode(wrap,{text:selectionCodes[selectionIndex],width:250,height:250,correctLevel:QRCode.CorrectLevel.L});$('qrCounter').textContent=`${selectionIndex+1} of ${selectionCodes.length}`;$('prevQr').disabled=selectionIndex===0;$('nextQr').textContent=selectionIndex===selectionCodes.length-1?'Done':'Next code';}
function moveQr(d){if(d===1&&selectionIndex===selectionCodes.length-1){$('outputStatus').textContent='All QR parts displayed. Keep this selection until the computer confirms it was received.';return;}selectionIndex=Math.max(0,Math.min(selectionCodes.length-1,selectionIndex+d));renderSelectionQr();}
$('scanBatchBtn').addEventListener('click',startScanner);$('stopScanBtn').addEventListener('click',stopScanner);$('continueBtn').addEventListener('click',openPick);$('clearBatchBtn').addEventListener('click',clearBatch);$('homeBtn').addEventListener('click',()=>show('home'));$('makeQrBtn').addEventListener('click',makeSelection);$('prevQr').addEventListener('click',()=>moveQr(-1));$('nextQr').addEventListener('click',()=>moveQr(1));$('backPickBtn').addEventListener('click',openPick);
if('serviceWorker'in navigator)window.addEventListener('load',async()=>{try{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;const c=await caches.open('stock-pick-offline-v2');const a=await c.match('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js');const b=await c.match('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');$('storageState').textContent=a&&b?'· Offline app and QR tools cached':'· App cached; open online again to cache QR tools';}catch(e){$('storageState').textContent='· Offline install unavailable';}});
if(navigator.storage?.persist)navigator.storage.persist();updateNet();if(loadSaved())$('installHint').classList.remove('hidden');if(!window.matchMedia('(display-mode: standalone)').matches)$('installHint').classList.remove('hidden');
