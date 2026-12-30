const CACHE='worklyra-live-v53';
const CORE=['./','index.html','styles.css?v=53','app.js?v=53','import.js?v=53','sync.js?v=53','config.js?v=53','manifest.webmanifest?v=53','logo.svg','icons/calendar-check.svg','icons/clipboard-list.svg','icons/package.svg','icons/folder-open.svg','icons/settings.svg','icons/plus.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;if(new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
