
import * as T from '../vendor/three.module.min.js';
import {verified} from '../upstream.js';
import {upstream} from './world.js';
import {assets} from './assets.js';

const srgb=rgb=>new T.Color().setRGB(...rgb,T.SRGBColorSpace);
function part(g,color,metal=false){
  const mat=new T.MeshStandardMaterial({color,metalness:metal?.22:.05,roughness:metal?.44:.72});
  const o=new T.Mesh(g,mat);o.castShadow=o.receiveShadow=true;
  return o;
}
export function disposeTree(scene){
  const set=new Set();
  scene.traverse(o=>{
    for(const x of [o.geometry,o.material,o.material?.map,o.shadow?.map])if(x)set.add(x);
  });
  for(const o of set)o.dispose();
}
export function place(o,p,q){
  o.position.fromArray(p);o.quaternion.set(q[1],q[2],q[3],q[0]).normalize();
}
export function move(o,flat,i){
  o.position.fromArray(flat,i);
  o.quaternion.set(flat[i+4],flat[i+5],flat[i+6],flat[i+3]).normalize();
}
function solid({type,size:[a,b,c]}){
  if(type===6)return new T.BoxGeometry(2*a,2*b,2*c);
  if(type===5)return new T.CylinderGeometry(a,a,2*b,24).rotateX(Math.PI/2);
  if(type===3)return new T.CapsuleGeometry(a,2*b,5,18).rotateX(Math.PI/2);
  return new T.SphereGeometry(a,16,10);
}
function swatch({name,robot,prop,b},j){
  if(prop&&!robot&&name.startsWith('prop-')){
    if(prop==='laptop'||prop==='tabletstand')return 0x586575;
    if(prop==='papers'||prop==='slips')return 0xf7f1e5;
    return [0x6c8292,0xd7b6a2,0x52605b,0x996848,0x958f7e,0xf0e3c5,0x647e77][b%7];
  }
  if(name==='headphones')return 0x17768e;
  if(robot)return name.startsWith('left-finger')?0xde5c2d:/wheel|fork|finger/.test(name)?0x243444:0xaab8c8;
  if(name==='desk')return 0xe4d4ba;
  if(name==='chair'||name==='seat-cushion')return 0x535868;
  if(name==='shelf-worktop'||name==='worktop-apron')return 0x4a4a53;
  if(name.startsWith('bed-'))return name.endsWith('topper')?0x9dabae:name.endsWith('mattress')?0xd0d0ca:0x977659;
  if(name.startsWith('closet'))return /door/.test(name)?(j>1?0x71685f:0xdfd6c5):0xd6cdc1;
  if(name==='wall-panel')return 0xb29570;
  return 0xece6db;
}

export function mountProxies(scene,info){
  const groups=new Map(),moving=[],secondary=[];
  let outline;
  for(const item of info.groups){
    const root=new T.Group(),proxy=new T.Group(),visual=new T.Group();
    root.name=item.name;root.add(proxy,visual);
    groups.set(item.name,{item,root,proxy,visual});
    if(item.index>=0)moving.push([root,7*item.index]);
    place(root,item.pose,item.pose.slice(3));
    for(const [j,g] of item.geoms.entries()){
      const obj=part(solid(g),swatch(item,j));
      place(obj,g.p,g.q);
      if(item.name==='headphones'){
        const lines=new T.LineSegments(new T.EdgesGeometry(obj.geometry),new T.LineBasicMaterial({color:0x70effc}));
        // A thin outline in the live view shows where the jaws meet the real
        // contact volume. Keep the five authored visual meshes visible inside.
        outline=new T.LineSegments(new T.EdgesGeometry(obj.geometry),new T.LineBasicMaterial({
          color:0x7beaf5,transparent:true,opacity:.68,depthWrite:false
        }));
        place(outline,g.p,g.q);outline.visible=false;root.add(outline);
        obj.add(lines);
      }
      proxy.add(obj);
    }
    if(item.name.startsWith('prop-'))secondary.push(root);
    scene.add(root);
  }
  function mode(contact){
    for(const {item,proxy,visual} of groups.values()){
      const use=visual.children.length>0&&(!contact||(!item.robot&&item.b!==info.hp));
      visual.visible=use;proxy.visible=!use;
    }
  }
  function update(s,focus,contact){
    for(const [node,i] of moving)move(node,s.pose,i);
    // A cutaway in the close views omits neighbouring clutter which can
    // otherwise sit between the moving camera and both contact surfaces.
    for(const group of secondary)group.visible=focus<.42;
    if(outline)outline.visible=focus>.48&&(!s.done)&&(s.holding||s.contacts.some(c=>c.hand)||['open','reach','close','let'].includes(s.stage))&&!contact;
  }
  return {groups,mode,update};
}

export async function loadRobot(groups,signal){
  const digest=assets['robot.raw'];
  const r=await fetch(new URL('./robot.bin?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Robot display geometry unavailable');
  const decompressed=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const b=await verified(decompressed,digest);
  if(signal.aborted)return;
  const n=new DataView(b).getUint32(0,true);
  const index=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));
  for(const a of index){
    const p=n+4+a.offset,geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(b,p,3*a.vertices),3));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(b,p+12*a.vertices,a.indices),1));
    geo.computeVertexNormals();
    const obj=part(geo,srgb(a.rgb),a.rgb[0]>.5);
    obj.name=a.name;
    groups.get(a.body).visual.add(obj);
  }
}

// Native MSH files begin with counts for xyz, normals, uv and indexed triangles.
// Keep the author's object-local positions, normals and colours. Textures are omitted.
function mesh(bytes,color){
  const [v,n,t,f]=new Int32Array(bytes,0,4);
  if(v<=0||n!==v||f<=0||t<0||16+4*(3*v+3*n+2*t+3*f)!==bytes.byteLength)throw Error('Unexpected visual mesh');
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(new Float32Array(bytes,16,3*v),3));
  geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(bytes,16+12*v,3*n),3));
  geo.setIndex(new T.BufferAttribute(new Uint32Array(bytes,16+12*(v+n)+8*t,3*f),1));
  const node=part(geo,srgb(color),false);
  node.material.side=T.DoubleSide;
  return node;
}
export async function loadRoom(groups,info,signal,onchange){
  const names=['headphones','desk','chair','shelf-worktop','lower-shelves','upper-shelves-sides','upper-shelves'];
  const q=names.flatMap(name=>Object.keys(info.rgb).filter(x=>x.startsWith(name+'.')));
  const sets=new Map(),ok=new Set();
  if(q.length!==21)throw Error('Unexpected mesh index');
  // Two simultaneous requests at most. Swap an object only when complete.
  async function fetchNext(){
    while(q.length&&!signal.aborted){
      const key=q.shift(), name=key.split('.')[0];
      try{
        const b=await upstream('home/mujoco/'+key+'.msh',signal);
        if(signal.aborted)return;
        let cache=sets.get(name);
        if(!cache)sets.set(name,cache=new Map());
        cache.set(key,b);
        const all=Object.keys(info.rgb).filter(x=>x.startsWith(name+'.'));
        if(all.length!==cache.size)continue;
        const parts=all.map(file=>mesh(cache.get(file),info.rgb[file]));
        groups.get(name).visual.add(...parts);
        ok.add(name);onchange({item:name,loaded:ok.size,headphones:ok.has('headphones')});
      }catch(e){if(signal.aborted)return}
    }
  }
  await Promise.all([fetchNext(),fetchNext()]);
  if(!signal.aborted)onchange({loaded:ok.size,headphones:ok.has('headphones'),finished:true});
}
