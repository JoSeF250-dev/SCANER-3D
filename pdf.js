// Étiquettes OptiNest : pour chaque « Pièce n° » on lit le nom (2 lignes avant) et les cotes (ligne après)
export async function lire(file){
  const lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.mjs';
  const doc=await lib.getDocument({data:await file.arrayBuffer()}).promise,L=[];
  for(let i=1;i<=doc.numPages;i++)L.push(...(await (await doc.getPage(i)).getTextContent()).items.map(t=>t.str.trim()).filter(Boolean));
  for(let i=L.length-1;i>0;i--)if(L[i]==='…'){L[i-1]+='…';L.splice(i,1)}
  const out=[];L.forEach((l,i)=>{const n=l.match(/^Pièce n°\s*(\d+)/),d=(L[i+1]||'').match(/^([\d.]+) × ([\d.]+)/);
    if(n&&d)out.push({n:n[1],nom:L[i-2],projet:L[i-3]||'',d:[+d[1],+d[2]].sort((a,b)=>b-a)})});
  return out;
}
// Numéro → pièces 3D de même nom et de mêmes cotes (le 3D inclut le chant : tolérance 3 mm)
export function lier(p,labels){
  const norm=s=>s.split(' | ').pop().replace(/(_\d+| *\(\d+\))+$/,'').replace(/([a-z\]])\d$/i,'$1').replace(/ *\[\d+\]/g,'').replace(/…$/,'').trim().toLowerCase();
  p.numeros={};
  for(const l of labels){
    // « Joue [droite, gauche] » regroupe joue droite et joue gauche
    const g=l.nom.match(/^(.*?) *\[([^\]]*,[^\]]*)\]/),noms=g?g[2].split(',').map(x=>norm(g[1]+' '+x.trim())):[norm(l.nom)];
    p.numeros[l.n]=p.parts.filter(q=>{const a=norm(q.name),d=[q.length,q.width,q.thick].sort((x,y)=>y-x);
      return noms.some(b=>a===b||(a.startsWith(b)&&(l.nom.endsWith('…')||/^\d$/.test(a.slice(b.length)))))&&Math.abs(d[0]-l.d[0])<=3&&Math.abs(d[1]-l.d[1])<=3}).map(q=>q.ref);
  }
  return Object.values(p.numeros).filter(r=>r.length).length;
}
