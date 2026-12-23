const V='atelier-12',F=['./','index.html','app.js','import.js','manifest.json','icon.png','vendor/three.module.js','vendor/OrbitControls.js','vendor/TDSLoader.js','vendor/jsQR.js'];
self.oninstall=e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))))};
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));
self.onfetch=e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
