const CACHE='stock-pick-offline-v2';
const CORE=['./index.html','./styles.css','./app.js','./scanner.html','./scanner.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
const LIBS=[
 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(CACHE);await c.addAll(CORE);
 for(const url of LIBS){try{const r=await fetch(url,{mode:'cors',cache:'reload'});if(r.ok)await c.put(url,r.clone());}catch(e){}}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET')return;event.respondWith((async()=>{const cached=await caches.match(event.request);if(cached)return cached;try{const response=await fetch(event.request);if(response.ok&&(u.origin===location.origin||LIBS.includes(event.request.url))){const c=await caches.open(CACHE);c.put(event.request,response.clone());}return response;}catch(e){return (await caches.match('./index.html'))||Response.error();}})());});
