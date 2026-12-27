// 3DS = géométrie et positions ; DXF 3D = noms des caissons et pièces (même ordre)
const dims=pts=>[0,1,2].map(j=>{let a=Infinity,b=-Infinity;for(const p of pts){a=Math.min(a,p[j]);b=Math.max(b,p[j])}return b-a}).sort((a,b)=>b-a);
function read3ds(buf){
  const d=new DataView(buf),out=[];
  (function walk(a,b,name){while(a+6<=b){const id=d.getUint16(a,true),n=d.getUint32(a+2,true);if(n<6)return;let s=a+6;const e=a+n;
    if(id===0x4D4D||id===0x3D3D||id===0x4100)walk(s,e,name);
    else if(id===0x4000){let t='';while(s<e&&d.getUint8(s))t+=String.fromCharCode(d.getUint8(s++));walk(s+1,e,t)}
    else if(id===0x4110)out.push({name,pts:Array.from({length:d.getUint16(s,true)},(_,k)=>[0,4,8].map(o=>d.getFloat32(s+2+12*k+o,true)))});
    a=e}})(0,buf.byteLength);
  return out;
}
function readDxf(text){
  const L=text.split(/\r?\n/),blocks=[];let block=null,face=null,inHead=false,kind='';
  for(let i=0;i+1<L.length;i+=2){const c=+L[i],v=L[i+1].trim();
    if(c===0){face=null;kind=v;inHead=v==='BLOCK';if(v==='BLOCK')blocks.push(block={name:'',pts:[],ins:[]});else if(v==='ENDBLK')block=null;else if(v==='3DFACE'&&block)face=[]}
    else if(c===2&&inHead&&!block.name)block.name=v;
    else if(c===2&&kind==='INSERT'&&block)block.ins.push(v);
    else if(face&&c>=10&&c<=33){const k=c%10,a=Math.floor(c/10)-1;if(a===0)face[k]=[0,0,0];if(face[k])face[k][a]=+v;if(c===33)block.pts.push(...face.filter(Boolean))}
  }
  // un bloc peut reprendre la géométrie d'un autre (pièces ou meubles répétés)
  const par=new Map(blocks.map(b=>[b.name,b])),geo=(b,n)=>!b||n>6?[]:b.pts.length?b.pts:b.ins.flatMap(x=>geo(par.get(x),n+1));
  return blocks.map(b=>({name:b.name,pts:geo(b,0)})).filter(b=>b.pts.length&&b.name.split('.').length>2);
}
export async function build(f3ds,fdxf){
  const buf=await f3ds.arrayBuffer(),raw=await fdxf.arrayBuffer();
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{text=new TextDecoder('windows-1252').decode(raw)}
  const solids=read3ds(buf).filter(o=>o.pts.length),named=readDxf(text),seen={},parts=[];
  // même pièce = même nom (sans numéro) et mêmes cotes ; on cherche à partir de la dernière trouvée
  const nom=s=>s.toLowerCase().replace(/[^a-zà-ÿ]/g,'');
  const infos=named.map(n=>{const [,cab,...r]=n.name.split('.');return {cab,piece:r.join('.'),d:dims(n.pts),pris:false}});
  let j=0,lies=0;
  solids.forEach((o,i)=>{seen[o.name]=(seen[o.name]||0)+1;const d=dims(o.pts),a=nom(o.name);let name=o.name,k=-1;
    const ok=(n,strict)=>!n.pris&&n.d.every((x,q)=>Math.abs(x-d[q])<1.5)&&(!strict||nom(n.piece).startsWith(a)||a.startsWith(nom(n.piece)));
    for(const strict of [true,false]){for(let t=0;t<infos.length&&k<0;t++){const q=(j+t)%infos.length;if(ok(infos[q],strict)&&(strict||t<3))k=q}if(k>=0)break}
    if(k>=0){infos[k].pris=true;name=infos[k].cab+' | '+infos[k].piece;j=k+1;lies++}
    parts.push({ref:'P'+String(i+1).padStart(3,'0'),name,length:Math.round(d[0]),width:Math.round(d[1]),thick:Math.round(d[2]),object:o.name+'#'+seen[o.name],done:0})});
  // meuble répété : reprendre le caisson seulement s'il n'y a qu'une possibilité
  parts.forEach((p,i)=>{if(p.name.includes(' | '))return;const d=dims(solids[i].pts),a=nom(solids[i].name);
    const c=new Set(infos.filter(n=>nom(n.piece)===a&&n.d.every((x,q)=>Math.abs(x-d[q])<1.5)).map(n=>n.cab+' | '+n.piece));if(c.size===1)p.name=[...c][0]});
  if(!solids.length||lies<named.length/2)throw new Error(`Le 3DS et le DXF ne correspondent pas (${lies} pièces sur ${named.length}).`);
  let bin='';new Uint8Array(buf).forEach(x=>bin+=String.fromCharCode(x));
  return {name:f3ds.name.replace(/\.3ds$/i,''),model:btoa(bin),projet:named[0]?.name.split('.')[0],parts};
}
