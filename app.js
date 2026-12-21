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
  cur=packs[name];if(!cur)return;$('proj').value=name;sel=null;if(model)scene.remove(model);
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
    x.color.set(on?0xff6a00:p&&p.done?0x2e8b57:0xd8c3a0);x.transparent=!!sel&&!on;x.opacity=x.transparent?.25:1;x.depthWrite=!x.transparent;x.needsUpdate=true});
  $('list').replaceChildren(...cur.parts.map(p=>{const li=document.createElement('li');li.textContent=`${p.done?'✓ ':''}${p.ref} : ${p.name}`;li.onclick=()=>show(p.ref);return li}));
  const n=cur.parts.filter(p=>p.done).length;$('count').textContent=`${n} montées, ${cur.parts.length-n} restantes`;
}
function show(ref){const p=cur.parts.find(p=>p.ref===ref);sel=ref;
  $('info').textContent=`${p.name}\n${p.ref}\n${p.length??'?'} × ${p.width??'?'} × ${p.thick??'?'} mm${p.object?'':'\nNon reliée à la 3D : à relier sur le PC'}`;draw()}
async function scan(code){
  const name=Object.keys(packs).find(n=>packs[n].parts.some(p=>p.ref===code));
  if(!name){$('info').textContent='Référence inconnue : '+code;return}
  if(cur!==packs[name])open(name);
  cur.parts.find(p=>p.ref===code).done=1;show(code);navigator.vibrate?.(100);await save(cur);
}
function list(){$('proj').replaceChildren(...Object.keys(packs).map(n=>new Option(n)))}
$('file').onchange=async e=>{try{const p=JSON.parse(await e.target.files[0].text());if(!p.model||!p.parts)throw 0;
  p.parts.forEach(q=>q.done=packs[p.name]?.parts.find(o=>o.ref===q.ref)?.done||0);packs[p.name]=p;await save(p);list();open(p.name);$('info').textContent='Meuble importé. Scannez une pièce.'}
  catch{$('info').textContent='Fichier meuble invalide.'}e.target.value=''};
$('proj').onchange=e=>open(e.target.value);
$('code').onchange=e=>{const v=e.target.value.trim();e.target.value='';if(v)scan(v)};
function explode(){meshes.forEach(m=>m.position.copy(m.userData.base).addScaledVector(m.userData.dir,$('explode').value/100))}
$('explode').oninput=explode;
let stream;const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('v').style.display='none';$('scan').textContent='Scanner un QR'}
$('scan').onclick=async()=>{
  if(stream)return stop();
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})}catch(e){$('info').textContent='Caméra refusée ou indisponible ('+e.name+')';return}
  const v=$('v');v.srcObject=stream;v.style.display='block';$('scan').textContent='Arrêter la caméra';await v.play();
  (function loop(){if(!stream)return;
    if(v.videoWidth){cv.width=640;cv.height=640*v.videoHeight/v.videoWidth;cx.drawImage(v,0,0,cv.width,cv.height);
      const r=jsQR(cx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height);
      if(r&&r.data){stop();scan(r.data.trim());return}}
    requestAnimationFrame(loop)})();
};
new ResizeObserver(()=>{R.setSize(view.clientWidth,view.clientHeight);cam.aspect=view.clientWidth/view.clientHeight;cam.updateProjectionMatrix()}).observe(view);
R.setAnimationLoop(()=>R.render(scene,cam));
(await store('readonly')).getAll().onsuccess=e=>{e.target.result.forEach(p=>packs[p.name]=p);list();if($('proj').value)open($('proj').value)};
navigator.serviceWorker?.register('sw.js');
