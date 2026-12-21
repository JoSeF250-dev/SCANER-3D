const V='atelier-1',F=['./','index.html','app.js','manifest.json','icon.png','vendor/three.module.js','vendor/OrbitControls.js','vendor/TDSLoader.js','vendor/jsQR.js'];
self.oninstall=e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)));
self.onfetch=e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
