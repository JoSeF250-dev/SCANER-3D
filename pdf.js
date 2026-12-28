// Étiquettes OptiNest : pour chaque « Pièce n° » on lit le nom (2 lignes avant) et les cotes (ligne après)
export async function lire(file){
  const lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.mjs';
  const doc=await lib.getDocument({data:await file.arrayBuffer()}).promise,L=[];
  const pages=[];
  for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i),items=[];
    for(const t of (await page.getTextContent()).items){const x=t.str.trim();if(!x)continue;
      if(x==='…'&&items.length){items[items.length-1].s+='…';continue}items.push({s:x,t})}
    pages.push({page,items});L.push(...items.map(i=>i.s))}
  const out=[];L.forEach((l,i)=>{const n=l.match(/^Pièce n°\s*(\d+)/),d=(L[i+1]||'').match(/^([\d.]+) × ([\d.]+)/);
    if(n&&d)out.push({n:n[1],nom:L[i-2],projet:L[i-3]||'',d:[+d[1],+d[2]].sort((a,b)=>b-a)})});
  // numéro absent du texte : le lire dans le QR placé sous les cotes de chaque étiquette
  if(!out.length){const E=4,cv=document.createElement('canvas'),g=cv.getContext('2d',{willReadFrequently:true});
    for(const {page,items} of pages){const vp=page.getViewport({scale:E});cv.width=vp.width;cv.height=vp.height;
      await page.render({canvasContext:g,viewport:vp}).promise;
      items.forEach((it,i)=>{const d=it.s.match(/^([\d.]+) × ([\d.]+)$/);if(!d||i<1)return;
        // le nom est avant ou après les cotes selon l'ordre choisi dans OptiNest (avant : la matière « …, 17 »)
        
        const [x,y]=vp.convertToViewportPoint(it.t.transform[4]+it.t.width/2,it.t.transform[5]);
        const im=g.getImageData(Math.max(0,x-35*E),Math.max(0,y),70*E,62*E),q=window.jsQR(im.data,im.width,im.height),n=q&&q.data.match(/(\d+)\s*$/);
        if(!n)return;const projet=q.data.replace(/\s*(pi[eè]ce\s*n°\s*)?\d+\s*$/i,'');
        // « projet, matière, cotes, nom » : le projet est 2 lignes avant ; sinon le nom précède les cotes
        const avant=(items[i-2]?.s||'').replace(/…$/,''),nom=projet&&avant&&projet.startsWith(avant)?items[i+1]?.s:items[i-1].s;
        if(nom)out.push({n:n[1],nom,projet:projet||items[i-3]?.s||'',d:[+d[1],+d[2]].sort((a,b)=>b-a)})})}}
  return out;
}
// Numéro → pièces 3D de même nom et de mêmes cotes (le 3D inclut le chant : tolérance 3 mm)
export function lier(p,labels){
  const norm=s=>s.split(' | ').pop().replace(/(_\d+| *\(\d+\))+$/,'').replace(/([a-z\]])\d$/i,'$1').replace(/ *\[\d+\]/g,'').replace(/…$/,'').replace(/ *\[\d*$/,'').trim().toLowerCase();
  p.numeros={};
  for(const l of labels){
    // « Joue [droite, gauche] » regroupe joue droite et joue gauche
    const g=l.nom.match(/^(.*?) *\[([^\]]*,[^\]]*)\]/)||(/\[droite, ?gau/i.test(l.nom)?[0,l.nom.split('[')[0].trim(),'droite,gauche']:null),noms=g?g[2].split(',').map(x=>norm(g[1]+' '+x.trim())):[norm(l.nom)];
    p.numeros[l.n]=p.parts.filter(q=>{const a=norm(q.name.includes(' | ')?q.name:q.name.replace(/\s+\d+$/,'')),d=[q.length,q.width,q.thick].sort((x,y)=>y-x);
      return noms.some(b=>a===b||(a.startsWith(b)&&(l.nom.endsWith('…')||/^\d$/.test(a.slice(b.length)))))&&Math.abs(d[0]-l.d[0])<=4&&Math.abs(d[1]-l.d[1])<=4}).map(q=>q.ref);
  }
  return Object.values(p.numeros).filter(r=>r.length).length;
}
