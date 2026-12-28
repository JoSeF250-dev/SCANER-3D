import {lire,lier} from './pdf.js';
import {build} from './import.js';
import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {TDSLoader} from './vendor/TDSLoader.js';
const $=id=>document.getElementById(id);
let packs={},cur=null,meshes=[],sel=null;
const idb=new Promise((ok,ko)=>{const r=indexedDB.open('atelier',1);r.onupgradeneeded=()=>r.result.createObjectStore('m',{keyPath:'name'});r.onsuccess=()=>ok(r.result);r.onerror=ko});
const store=async mode=>(await idb).transaction('m',mode).objectStore('m');
const save=async p=>(await store('readwrite')).put(p);
const cabDe=p=>p.name.includes(' | ')?p.name.split(' | ')[0]:'';
const court=n=>n.split(' | ').pop().replace(/([a-z\]])\d$/i,'$1');

// Une vue 3D : rotation au doigt, cotes en mm dessinées par-dessus
function vue(id){
  const el=$(id),R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));
  const cv=document.createElement('canvas'),g=cv.getContext('2d');el.append(R.domElement,cv);
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xffffff);scene.add(new THREE.HemisphereLight(0xffffff,0x777777,2.4));
  const cam=new THREE.PerspectiveCamera(30,1,1,1e6),ctl=new OrbitControls(cam,R.domElement),grp=new THREE.Group();grp.rotation.x=-Math.PI/2;scene.add(grp);
  const v={el,R,cam,grp,box:null,list:[]};
  v.set=(src,color)=>{grp.clear();v.list=src.map(s=>{const m=new THREE.Mesh(s.geometry,new THREE.MeshLambertMaterial());m.position.copy(s.position);m.userData=s.userData;
    m.add(new THREE.LineSegments(s.userData.edges,new THREE.LineBasicMaterial({color:0x333333})));color(m);grp.add(m);return m})};
  v.frame=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w)return;R.setSize(w,h);cv.width=w;cv.height=h;cam.aspect=w/h;cam.updateProjectionMatrix();
    grp.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(grp),c=b.getCenter(new THREE.Vector3()),r=b.getSize(new THREE.Vector3()).length()/2;
    ctl.target.copy(c);cam.position.copy(c).add(new THREE.Vector3(.6,.45,1).normalize().multiplyScalar(r/Math.sin(Math.PI/12)*1.1/Math.min(1,w/h)));ctl.update()};
  R.setAnimationLoop(()=>{if(!el.clientWidth)return;R.render(scene,cam);g.clearRect(0,0,cv.width,cv.height);if(v.box)cotes(v,g,cv.width,cv.height)});
  return v;
}
function cotes(v,g,w,h){
  const {min:a,max:b}=v.box,c=v.box.getCenter(new THREE.Vector3()),P=(x,y,z)=>{const p=new THREE.Vector3(x,y,z).project(v.cam);return [(p.x+1)*w/2,(1-p.y)*h/2]},mid=P(c.x,c.y,c.z);
  const cote=(p,q,val)=>{const m=[(p[0]+q[0])/2,(p[1]+q[1])/2],d=[q[0]-p[0],q[1]-p[1]],l=Math.hypot(...d)||1;let n=[-d[1]/l,d[0]/l];
    if(n[0]*(m[0]-mid[0])+n[1]*(m[1]-mid[1])<0)n=[-n[0],-n[1]];const A=[p[0]+n[0]*9,p[1]+n[1]*9],B=[q[0]+n[0]*9,q[1]+n[1]*9];
    g.strokeStyle='#0a5fb4';g.beginPath();g.moveTo(...p);g.lineTo(...A);g.lineTo(...B);g.lineTo(...q);g.stroke();
    const t=String(Math.round(val));g.font='bold 12px sans-serif';const tw=g.measureText(t).width+6,x=Math.min(w-tw/2,Math.max(tw/2,(A[0]+B[0])/2+n[0]*9)),y=Math.min(h-8,Math.max(8,(A[1]+B[1])/2+n[1]*9));
    g.fillStyle='#fff';g.fillRect(x-tw/2,y-7,tw,14);g.fillStyle='#0a5fb4';g.textAlign='center';g.textBaseline='middle';g.fillText(t,x,y)};
  cote(P(a.x,a.y,b.z),P(b.x,a.y,b.z),b.x-a.x);cote(P(b.x,a.y,b.z),P(b.x,a.y,a.z),b.z-a.z);cote(P(a.x,a.y,b.z),P(a.x,b.y,b.z),b.y-a.y);
}
const V=[vue('v0'),vue('v1'),vue('v2'),vue('v3')];
const peindre=(m,c,o=1)=>{const x=m.material;x.color.set(c);x.transparent=o<1;x.opacity=o;x.depthWrite=o===1;x.needsUpdate=true};
const matiere=m=>peindre(m,m.userData.p.thick>=18?0x8b9095:0xcdbfa9);
const marque=m=>m.userData.p.ref===sel?peindre(m,0xff6a00):peindre(m,0xcdbfa9,.2);

function open(name){
  cur=packs[name];if(!cur)return;
  const o=new TDSLoader().parse(Uint8Array.from(atob(cur.model),c=>c.charCodeAt(0)).buffer,'');
  const seen={};meshes=[];o.traverse(m=>{if(!m.isMesh)return;seen[m.name]=(seen[m.name]||0)+1;const p=cur.parts.find(p=>p.object===m.name+'#'+seen[m.name]);if(!p)return;
    m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();m.userData={p,edges:new THREE.EdgesGeometry(m.geometry)};meshes.push(m)});
}
function ecran(nom,titre){document.querySelector('.row').hidden=false;$('piece').hidden=nom!=='piece';$('projet').hidden=nom!=='projet';$('see').hidden=nom==='projet';
  document.querySelector('main').classList.toggle('result',!!nom);$('title').textContent=titre||'Atelier';$('choices').replaceChildren()}
// Plusieurs pièces du même nom : la 3D montre tout de suite chaque emplacement possible
function apercu(found){
  const k=found[0].k;if(cur!==k)open(k.name);const refs=new Set(found.filter(x=>x.k===k).map(x=>x.p.ref));
  sel=null;ecran('piece',court(found[0].p.name));document.querySelector('.row').hidden=true;
  $('n0').textContent=(cur.projet||cur.name)+' · '+refs.size+' emplacements possibles';
  V[0].box=null;V[0].set(meshes,m=>refs.has(m.userData.p.ref)?peindre(m,0xff6a00):peindre(m,0xcdbfa9,.2));V[0].frame();scrollTo(0,0);
  setTimeout(()=>illustrer(found),50);
}
// Une image 3D par pièce possible : son caisson, la pièce en orange (un seul moteur pour toutes)
let photo;
async function illustrer(found){
  photo??=new THREE.WebGLRenderer({antialias:true});photo.setSize(320,320,false);
  const cartes=[...$('choices').children];
  for(const [i,x] of found.entries()){
    const b=cartes[i];if(!b?.isConnected)return;if(x.k!==cur)continue;
    const cab=cabDe(x.p),sc=new THREE.Scene(),grp=new THREE.Group();grp.rotation.x=-Math.PI/2;sc.background=new THREE.Color(0xffffff);
    sc.add(grp,new THREE.HemisphereLight(0xffffff,0x777777,2.4));
    for(const s of meshes.filter(m=>cab?cabDe(m.userData.p)===cab:m.userData.p===x.p)){
      const on=s.userData.p===x.p,m=new THREE.Mesh(s.geometry,new THREE.MeshLambertMaterial({color:on?0xff6a00:0xcdbfa9,transparent:!on,opacity:on?1:.2,depthWrite:on}));
      m.position.copy(s.position);m.add(new THREE.LineSegments(s.userData.edges,new THREE.LineBasicMaterial({color:0x333333})));grp.add(m)}
    sc.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(grp),c=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2,cam=new THREE.PerspectiveCamera(30,1,1,1e6);
    cam.position.copy(c).add(new THREE.Vector3(.6,.45,1).normalize().multiplyScalar(r/Math.sin(Math.PI/12)*1.1));cam.lookAt(c);cam.updateMatrixWorld();photo.render(sc,cam);
    const cv=document.createElement('canvas');cv.width=cv.height=320;const g=cv.getContext('2d');g.drawImage(photo.domElement,0,0,320,320);
    const img=new Image();img.src=cv.toDataURL();img.alt=x.p.name;b.prepend(img);
    await new Promise(requestAnimationFrame);
  }
}
function info(t){$('info').textContent=t}
function show(ref){scrollTo(0,0);
  const p=cur.parts.find(p=>p.ref===ref);sel=ref;info('');ecran('piece',court(p.name));
  const cab=cabDe(p),one=meshes.filter(m=>m.userData.p===p),box=meshes.filter(m=>cabDe(m.userData.p)===cab);
  $('n0').textContent=cur.projet||cur.name;$('n1').textContent=cab||'Caisson';$('n2').textContent=court(p.name);
  V[0].set(meshes,marque);V[1].set(box,marque);V[2].set(one,m=>peindre(m,0xff6a00));
  V.slice(0,3).forEach((v,i)=>{v.frame();v.box=i?new THREE.Box3().setFromObject(v.grp):null});
}
function voir(name){
  if(!packs[name])return info('Importez d’abord un projet.');
  open(name);sel=null;info('');ecran('projet','Voir un projet');
  $('proj').replaceChildren(...Object.keys(packs).map(n=>new Option(packs[n].projet||n,n)));$('proj').value=name;
  $('cab').replaceChildren(new Option('Tout le projet',''),...[...new Set(meshes.map(m=>cabDe(m.userData.p)).filter(Boolean))].map(c=>new Option(c,c)));
  isoler('');
}
let eclate=false,down;
// Caisson seul : choisi dans la liste ou touché dans le projet ('' = tout le projet)
let choisis=[];
function isoler(cab){
  choisis=cab?meshes.filter(m=>cabDe(m.userData.p)===cab):meshes;eclate=false;$('explode').textContent='Vue éclatée';
  V[3].box=null;V[3].set(choisis,matiere);V[3].frame();if(cab)V[3].box=new THREE.Box3().setFromObject(V[3].grp);
  $('cab').value=cab;$('n3').textContent=cab||(cur.projet||cur.name)+' · '+cur.parts.length+' pièces';
}
$('cab').onchange=e=>isoler(e.target.value);
$('explode').onclick=()=>{eclate=!eclate;$('explode').textContent=eclate?'Vue assemblée':'Vue éclatée';V[3].box=null;
  const all=new THREE.Box3();choisis.forEach(m=>all.union(m.geometry.boundingBox));const mid=all.getCenter(new THREE.Vector3());
  V[3].list.forEach((m,i)=>{m.position.copy(choisis[i].position);if(eclate)m.position.addScaledVector(choisis[i].geometry.boundingBox.getCenter(new THREE.Vector3()).sub(mid),.35)});V[3].frame()};
const dom=V[3].R.domElement;
dom.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
dom.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8||$('cab').value)return;
  const r=dom.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),V[3].cam);
  const hit=ray.intersectObjects(V[3].list,false)[0];if(hit&&cabDe(hit.object.userData.p))isoler(cabDe(hit.object.userData.p))});
$('proj').onchange=e=>voir(e.target.value);
$('see').onclick=()=>voir(cur?.name||Object.keys(packs)[0]);
// Les QR OptiNest contiennent le nom de la pièce : s'il y en a plusieurs, l'ouvrier choisit
const norm=n=>n.split(' | ').pop().replace(/(_\d+| *\(\d+\))+$/,'').replace(/([a-z\]])\d$/i,'$1').replace(/…$/,'').trim().toLowerCase();
function mark(p){show(p.ref);navigator.vibrate?.(100)}
async function scan(code){
  // texte fixe ajouté dans les options OptiNest avant la référence
  code=code.replace(/^.*r[eé]f[eé]r[ae]nce\s*:?\s*/i,'').trim();
  $('choices').replaceChildren();
  // QR « PROJET#pièce » : limite la recherche au projet ; QR = nom du projet seul : l'ouvre
  const plat=t=>t.toLowerCase().replace(/[_\s]+/g,' ').trim();
  let tag='';if(code.includes('#')){[tag,code]=code.split('#',2).map(x=>x.trim())}
  // OptiNest colle le projet et la référence : « CUISINE Mme FATIMASocle »
  if(!tag){for(const k of Object.values(packs))for(const nom of [k.projet,k.name]){if(!nom)continue;
    const re=new RegExp('^'+nom.split(/[_\s]+/).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[_\\s]*'),'i'),m=code.match(re);
    if(m&&m[0].length<code.length&&(!tag||nom.length>tag.length)){tag=nom}}
    if(tag){const re=new RegExp('^'+tag.split(/[_\s]+/).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[_\\s]*')+'[\\s#:-]*','i');code=code.replace(re,'')}}
  const projet=!tag&&Object.keys(packs).find(n=>plat(n)===plat(code));
  if(projet){open(projet);voir(projet);return}
  // Recherche dans tous les projets, le projet ouvert en premier
  const all=Object.values(packs).filter(k=>!tag||plat(k.name).includes(plat(tag))||plat(k.projet||'')===plat(tag)).sort((a,b)=>(b===cur)-(a===cur)).flatMap(k=>k.parts.map(p=>({k,p})));
  let found=all.filter(x=>x.p.ref===code);
  const go=({k,p})=>{if(cur!==k)open(k.name);return mark(p)};
  const num=code.match(/^(?:pi[eè]ce\s*n°\s*)?(\d+)$/i)?.[1];
  if(num){found=all.filter(x=>x.k.numeros?.[num]?.includes(x.p.ref));
    // les numéros recommencent à chaque projet : le projet ouvert est prioritaire
    if(found.some(x=>x.k===cur))found=found.filter(x=>x.k===cur);
    if(found.length&&new Set(found.map(x=>x.k)).size===1){go(found[0]);if(found.length>1){const refs=new Set(found.map(x=>x.p.ref));
      V[0].set(meshes,m=>refs.has(m.userData.p.ref)?peindre(m,0xff6a00):peindre(m,0xcdbfa9,.2));V[0].frame();info(`Pièce n° ${num} : ${refs.size} emplacements identiques.`)}return}}
  if(!found.length&&!num)found=all.filter(x=>norm(x.p.name)===norm(code));
  if(!found.length){info('Pièce inconnue : '+code);return}
  if(found.length===1)return go(found[0]);
  info(`${code} : ${found.length} pièces.\nComparez le caisson et la dimension avec l’étiquette.`);apercu(found);
  $('choices').replaceChildren(...found.map(x=>{const t=document.createElement('button');    t.textContent=`${x.k.projet||x.k.name}\n${x.p.name} : ${x.p.length} × ${x.p.width}`;t.onclick=()=>go(x);return t}));
}
// Les fichiers peuvent être choisis ensemble ou l'un après l'autre
const attente=new Map();
let partages=0,echecs=0;
async function importer(e){
  for(const f of e.target.files)if(/\.(3ds|dxf|pdf)$/i.test(f.name))attente.set(f.name.toLowerCase(),f);
  e.target.value='';
  const de=x=>[...attente.values()].filter(f=>f.name.toLowerCase().endsWith(x)),key=f=>f.name.replace(/\.[^.]+$/,'').toLowerCase();
  const models=de('.3ds'),dxfs=de('.dxf'),errors=[];let n=0;partages=0;
  if(!models.length&&!dxfs.length&&de('.pdf').length)return etiquettes(de('.pdf'));
  if(!models.length||!dxfs.length)return info(models.length?'3DS reçu. Appuyez encore sur « + Importer » et choisissez le DXF.':dxfs.length?'DXF reçu. Appuyez encore sur « + Importer » et choisissez le 3DS.':'Choisissez le fichier 3DS et le fichier DXF.');
  info('Patientez…');
  for(const m of models){
    const d=dxfs.find(f=>key(f)===key(m))||(models.length===1&&dxfs.length===1?dxfs[0]:null);
    if(!d){errors.push(m.name+' : DXF de même nom introuvable');continue}
    try{const p=await build(m,d);p.numeros=packs[p.name]?.numeros;packs[p.name]=p;await save(p);n++;if(localStorage.jeton){await publier(m,d,p);partages++}}catch(x){errors.push(m.name+' : '+x.message)}
  }
  if(de('.pdf').length&&n)return etiquettes(de('.pdf'));
  attente.clear();info(errors.length?errors.join('\n'):partages?'Prêt. Projet envoyé à tous les appareils.':'Prêt. Scannez une pièce.');
}
$('cao').onchange=importer;
$('code').onchange=e=>{const v=e.target.value.trim();e.target.value='';if(v)scan(v)};
navigator.storage?.persist?.();
let stream;const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('v').hidden=true}
$('scan').onclick=async()=>{
  if(stream)return stop();
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})}catch(e){info('Caméra refusée ou indisponible ('+e.name+')');return}
  const v=$('v');v.srcObject=stream;v.hidden=false;scrollTo(0,0);await v.play();
  (function loop(){if(!stream)return;
    if(v.videoWidth){cv.width=640;cv.height=640*v.videoHeight/v.videoWidth;cx.drawImage(v,0,0,cv.width,cv.height);
      const r=jsQR(cx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height);
      if(r&&r.data){stop();scan(r.data.trim());return}}
    requestAnimationFrame(loop)})();
};
(await store('readonly')).getAll().onsuccess=e=>{e.target.result.forEach(p=>packs[p.name]=p);synchroniser()};
navigator.serviceWorker?.register('sw.js');

// Projets partagés : dossier « projets » du dépôt GitHub (paires .3ds + .dxf de même nom)
const DEPOT=location.hostname.endsWith('.github.io')?location.hostname.split('.')[0]+'/'+location.pathname.split('/')[1]:'JoSeF250-dev/SCANER-3D';
var enCours;
async function synchroniser(){
  if(enCours||!navigator.onLine)return;enCours=true;
  try{
    const r=await fetch(`https://api.github.com/repos/${DEPOT}/contents/projets`,{cache:'no-store'});
    if(!r.ok&&r.status!==404)return;
    const files=r.ok?await r.json():[],vus=new Set(),errors=[];
    const base=f=>f.name.replace(/\.[^.]+$/,'').toLowerCase();
    for(const m of files.filter(f=>/\.3ds$/i.test(f.name))){
      const d=files.find(f=>/\.dxf$/i.test(f.name)&&base(f)===base(m));
      if(!d){errors.push(m.name+' : DXF de même nom introuvable');continue}
      const num=files.find(f=>f.name.toLowerCase()===base(m)+'.num.json'),ver=m.sha+d.sha+(num?.sha||''),name=m.name.replace(/\.3ds$/i,'');vus.add(name);
      if(packs[name]?.ver===ver)continue;
      try{const get=async f=>{const x=await fetch(f.download_url);if(!x.ok)throw new Error('téléchargement impossible');return new File([await x.blob()],f.name)};
        const p=await build(await get(m),await get(d));p.ver=ver;if(num)p.numeros=await (await fetch(num.download_url)).json();packs[p.name]=p;await save(p)}
      catch(x){errors.push(m.name+' : '+x.message)}
    }
    // un projet partagé supprimé de GitHub disparaît aussi des appareils
    for(const n of Object.keys(packs))if(packs[n].ver&&!vus.has(n)){delete packs[n];(await store('readwrite')).delete(n)}
    if(errors.length)info(errors.join('\n'));
  }catch{/* hors ligne : on garde les projets déjà enregistrés */}
  finally{enCours=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)synchroniser()});

// Envoi vers le dossier partagé, seulement depuis l'appareil qui a la clé (PC du bureau)
async function publier(m,d,p){
  const shas=[],base=m.name.replace(/\.3ds$/i,'');
  for(const [f,ext] of [[m,'.3ds'],[d,'.dxf']])shas.push(await envoyer(base+ext,new Uint8Array(await f.arrayBuffer())));
  if(p.numeros)shas.push(await envoyer(base+'.num.json',new TextEncoder().encode(JSON.stringify(p.numeros))));
  p.ver=shas.join('');await save(p);
}
$('cle').onclick=()=>{const k=prompt('Clé de partage GitHub (uniquement sur le PC du bureau) :',localStorage.jeton||'');
  if(k===null)return;if(k.trim())localStorage.jeton=k.trim();else localStorage.removeItem('jeton');info(k.trim()?'Partage activé sur cet appareil.':'Partage désactivé.')};

async function envoyer(nom,octets){
  const url=`https://api.github.com/repos/${DEPOT}/contents/projets/${encodeURIComponent(nom)}`,headers={Authorization:'Bearer '+localStorage.jeton,Accept:'application/vnd.github+json'};
  const old=await fetch(url,{headers,cache:'no-store'});let bin='';octets.forEach(x=>bin+=String.fromCharCode(x));
  const r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({message:'Projet '+nom,content:btoa(bin),sha:old.ok?(await old.json()).sha:undefined})});
  if(!r.ok)throw new Error('L’envoi a échoué ('+r.status+'). Vérifiez la clé de partage.');
  return (await r.json()).content.sha;
}
async function etiquettes(pdfs){
  info('Lecture des étiquettes…');const msg=[];
  try{for(const f of pdfs){
    const labels=await lire(f),debut=labels[0]?.projet.replace(/…$/,'').toLowerCase();
    const p=Object.values(packs).find(k=>debut&&(k.projet||k.name).toLowerCase().startsWith(debut));
    if(!p){msg.push(labels.length?'Importez d’abord le 3DS et le DXF de ces étiquettes.':'Aucun « Pièce n° » dans ce PDF.');continue}
    const nb=lier(p,labels);await save(p);
    if(localStorage.jeton){const ver=await envoyer(p.name+'.num.json',new TextEncoder().encode(JSON.stringify(p.numeros)));if(p.ver){p.ver+=ver;p.ver='';await save(p)}}
    msg.push(`Prêt : ${nb} numéros reliés sur ${Object.keys(p.numeros).length}.`)}}
  catch(x){msg.push(x.message)}
  attente.clear();info(msg.join('\n'));synchroniser();
}
// Menu des projets
$('menu').onclick=()=>{const t=$('tiroir');t.hidden=!t.hidden;
  t.replaceChildren(...Object.keys(packs).map(n=>{const ligne=document.createElement('div'),b=document.createElement('button'),x=document.createElement('button');
    ligne.style.cssText='display:flex;gap:8px';b.textContent=packs[n].projet&&!/_\d+$/.test(n)?packs[n].projet:n;b.onclick=()=>{t.hidden=true;voir(n)};
    x.textContent='Supprimer';x.style.cssText='width:auto;flex:none;color:#ffb3a7';x.onclick=()=>supprimer(n);ligne.append(b,x);return ligne}));
  if(!t.children.length)t.textContent='Aucun projet pour le moment.'};

// Suppression : sur l'appareil, et dans le dossier partagé depuis le PC qui a la clé
async function supprimer(n){
  const partage=!!packs[n].ver;
  if(partage&&!localStorage.jeton)return info('Ce projet est partagé : supprimez-le depuis le PC du bureau.');
  if(!confirm('Supprimer « '+n+' »'+(partage?' sur tous les appareils ?':' ?')))return;
  try{
    if(localStorage.jeton){
      const headers={Authorization:'Bearer '+localStorage.jeton,Accept:'application/vnd.github+json'};
      const r=await fetch(`https://api.github.com/repos/${DEPOT}/contents/projets`,{headers,cache:'no-store'});
      if(!r.ok&&r.status!==404)throw new Error('Suppression impossible ('+r.status+'). Vérifiez la clé de partage.');
      for(const f of r.ok?await r.json():[]){if(f.name.replace(/(\.num\.json|\.3ds|\.dxf)$/i,'')!==n)continue;
        const d=await fetch(f.url.split('?')[0],{method:'DELETE',headers,body:JSON.stringify({message:'Suppression '+f.name,sha:f.sha})});
        if(!d.ok)throw new Error('Suppression impossible ('+d.status+').')}
    }
    delete packs[n];(await store('readwrite')).delete(n);
    if(cur?.name===n){cur=null;meshes=[];ecran('')}
    $('tiroir').hidden=true;info('Projet supprimé.');
  }catch(x){info(x.message)}
}
