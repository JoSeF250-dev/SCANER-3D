import {build} from './import.js';
import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {TDSLoader} from './vendor/TDSLoader.js';
const $=id=>document.getElementById(id), view=$('view');
const R=new THREE.WebGLRenderer({antialias:true});view.append(R.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xe8ecee);scene.add(new THREE.HemisphereLight(0xffffff,0x555555,2.5));
const cam=new THREE.PerspectiveCamera(40,1,1,100000),ctl=new OrbitControls(cam,R.domElement);
let packs={},cur=null,model,meshes=[],sel=null;
const idb=new Promise((ok,ko)=>{const r=indexedDB.open('atelier',1);r.onupgradeneeded=()=>r.result.createObjectStore('m',{keyPath:'name'});r.onsuccess=()=>ok(r.result);r.onerror=ko});
const store=async mode=>(await idb).transaction('m',mode).objectStore('m');
const save=async p=>(await store('readwrite')).put(p);
function open(name){
  cur=packs[name];if(!cur)return;sel=null;if(model)scene.remove(model);
  model=new TDSLoader().parse(Uint8Array.from(atob(cur.model),c=>c.charCodeAt(0)).buffer,'');model.rotation.x=-Math.PI/2;
  meshes=[];const seen={},all=new THREE.Box3();model.traverse(m=>{if(m.isMesh)meshes.push(m)});
  meshes.forEach(m=>{const n=m.name||'piece';seen[n]=(seen[n]||0)+1;m.userData.key=n+'#'+seen[n];
    m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();all.union(m.geometry.boundingBox);
    m.material=new THREE.MeshLambertMaterial();m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:0x333333})));m.userData.base=m.position.clone()});
  const mid=all.getCenter(new THREE.Vector3());meshes.forEach(m=>m.userData.dir=m.geometry.boundingBox.getCenter(new THREE.Vector3()).sub(mid));
  scene.add(model);const box=new THREE.Box3().setFromObject(model),c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3()).length();
  ctl.target.copy(c);cam.position.copy(c).add(new THREE.Vector3(.9,.6,1.5).multiplyScalar(s));ctl.update();explode();draw();
}
function draw(){
  meshes.forEach(m=>{const p=cur.parts.find(p=>p.object===m.userData.key),on=p&&p.ref===sel,x=m.material;
    x.color.set(on?0xff6a00:0xd8c3a0);x.transparent=!!sel&&!on;x.opacity=x.transparent?.22:1;x.depthWrite=!x.transparent;x.needsUpdate=true});
}
function info(t){$('info').textContent=t;$('info').hidden=!t}
function show(ref){const p=cur.parts.find(p=>p.ref===ref);sel=ref;
  const [cab,...rest]=p.name.split(' | '),piece=rest.join(' | ')||cab,m=meshes.find(m=>m.userData.key===p.object);
  $('view').hidden=$('explode').hidden=false;document.querySelector('main').classList.add('result');$('title').textContent=piece.replace(/([a-z\]])\d$/i,'$1');
  let pos='';if(m){const s=m.geometry.boundingBox.getSize(new THREE.Vector3()).toArray(),t=s.indexOf(Math.min(...s));pos='\nPosition : '+['verticale, de côté','verticale, de face','horizontale'][t]}
  info(`${rest.length?cab+'\n':''}${cur.projet||cur.name}\n${p.length} × ${p.width} × ${p.thick} mm${pos}`);draw()}
// Les QR OptiNest contiennent le nom de la pièce : s'il y en a plusieurs, l'ouvrier choisit
const norm=n=>n.split(' | ').pop().replace(/(_\d+| *\(\d+\))+$/,'').replace(/([a-z\]])\d$/i,'$1').replace(/…$/,'').trim().toLowerCase();
function mark(p){$('choices').replaceChildren();show(p.ref);navigator.vibrate?.(100)}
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
  if(projet){open(projet);info('Ce QR ne désigne pas une pièce.');return}
  // Recherche dans tous les projets, le projet ouvert en premier
  const all=Object.values(packs).filter(k=>!tag||plat(k.name).includes(plat(tag))||plat(k.projet||'')===plat(tag)).sort((a,b)=>(b===cur)-(a===cur)).flatMap(k=>k.parts.map(p=>({k,p})));
  let found=all.filter(x=>x.p.ref===code);
  if(!found.length)found=all.filter(x=>norm(x.p.name)===norm(code));
  const go=({k,p})=>{if(cur!==k)open(k.name);return mark(p)};
  if(!found.length){info('Pièce inconnue : '+code);return}
  if(found.length===1)return go(found[0]);
  info(`${code} : ${found.length} pièces.\nChoisissez le caisson et la dimension de l’étiquette.`);$('view').hidden=$('explode').hidden=true;
  $('choices').replaceChildren(...found.map(x=>{const t=document.createElement('button');    t.textContent=`${x.k.projet||x.k.name}\n${x.p.name} : ${x.p.length} × ${x.p.width}`;t.onclick=()=>go(x);return t}));
}
let eclate=false;
function explode(){meshes.forEach(m=>m.position.copy(m.userData.base).addScaledVector(m.userData.dir,eclate?.35:0))}
$('explode').onclick=()=>{eclate=!eclate;$('explode').textContent=eclate?'Vue assemblée':'Vue éclatée';explode()};
$('code').onchange=e=>{const v=e.target.value.trim();e.target.value='';if(v)scan(v)};
let stream;const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('v').hidden=true}
$('scan').onclick=async()=>{
  if(stream)return stop();
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})}catch(e){info('Caméra refusée ou indisponible ('+e.name+')');return}
  const v=$('v');v.srcObject=stream;v.hidden=false;await v.play();
  (function loop(){if(!stream)return;
    if(v.videoWidth){cv.width=640;cv.height=640*v.videoHeight/v.videoWidth;cx.drawImage(v,0,0,cv.width,cv.height);
      const r=jsQR(cx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height);
      if(r&&r.data){stop();scan(r.data.trim());return}}
    requestAnimationFrame(loop)})();
};
new ResizeObserver(()=>{R.setSize(view.clientWidth,view.clientHeight);cam.aspect=view.clientWidth/view.clientHeight;cam.updateProjectionMatrix()}).observe(view);
R.setAnimationLoop(()=>R.render(scene,cam));
(await store('readonly')).getAll().onsuccess=e=>{e.target.result.forEach(p=>packs[p.name]=p)};
navigator.serviceWorker?.register('sw.js');

// Plusieurs fichiers ou un dossier : chaque .3ds est associé au .dxf de même nom ; les PDF sont ignorés
async function importer(e){
  const files=[...e.target.files],key=f=>f.name.replace(/\.[^.]+$/,'').toLowerCase();
  const models=files.filter(f=>/\.3ds$/i.test(f.name)),dxfs=files.filter(f=>/\.dxf$/i.test(f.name)),errors=[];let n=0;
  info('Patientez…');
  for(const m of models){
    // même nom, ou le seul DXF quand il n'y a qu'un projet
    const d=dxfs.find(f=>key(f)===key(m))||(models.length===1&&dxfs.length===1?dxfs[0]:null);
    if(!d){errors.push(m.name+' : ajoutez aussi le fichier DXF de même nom');continue}
    try{const p=await build(m,d);packs[p.name]=p;await save(p);n++}catch(x){errors.push(m.name+' : '+x.message)}
  }
  if(!models.length)errors.push('Choisissez ensemble les fichiers 3DS et DXF.');
  info(errors.length?errors.join('\n'):'Prêt. Scannez une pièce.');e.target.value='';
}
$('cao').onchange=importer;
navigator.storage?.persist?.();
