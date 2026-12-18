// Bump this name whenever app files change so installed PWAs fetch the latest assets.
const V='stock-pick-v4-transfer-log-webcam';
const FILES=[
  './','./index.html','./manifest.webmanifest','./jsQR.js','./qrcode.js','./styles.css',
  './icon-192.png','./icon-512.png','./icon.svg',
  './scanner.html','./scanner.js','./transfer-log-scanner.html'
];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(response=>{
    if(response.ok&&new URL(e.request.url).origin===location.origin){const copy=response.clone();caches.open(V).then(c=>c.put(e.request,copy));}
    return response;
  }).catch(()=>caches.match('./index.html'))));
});
