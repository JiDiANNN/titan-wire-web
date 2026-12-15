const CACHE='titan-wire-v6';
const ASSETS=['./','./index.html','./style.css?v=6','./engine.js?v=6','./presentation.js?v=6','./progression.js?v=6','./game.js?v=6','./assets/sprites.js?v=6',
 ...['town','levi','eren','mikasa','titan','titan-b','colossal','effects','hud','mutant','armor','clean-levi','smile'].map(n=>'./assets/'+n+'.png?v=6'),
 ...['levi-portrait','eren-portrait','mikasa-portrait','armin','armin-6m','armin-15m','armin-50m','armin-fever','armin-mutant','armin-armor','score-blade'].map(n=>'./assets/'+n+'.png')];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('titan-wire-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put('./index.html',copy)));}return r;}).catch(()=>caches.match('./index.html')));return;
 }
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});

