import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function rounded(size,radius){
  const geometry=new T.BoxGeometry(size,size,size,8,8,8);
  const {position,normal}=geometry.attributes;
  const v=new T.Vector3(),base=new T.Vector3(),n=new T.Vector3(),h=size/2-radius;
  for(let k=0;k<position.count;k++){
    v.fromBufferAttribute(position,k);
    for(const axis of ['x','y','z']){
      const a=v[axis];
      v[axis]=Math.sign(a)*(Math.abs(a)===size/2?size/2:h*Math.min(1,Math.abs(a)/(size/4)));
    }
    base.copy(v).clampScalar(-h,h);
    n.subVectors(v,base).normalize();
    v.copy(base).addScaledVector(n,radius);
    position.setXYZ(k,v.x,v.y,v.z);
    normal.setXYZ(k,n.x,n.y,n.z);
  }
  return geometry;
}
function sticker(){
  const h=8.48,r=1.9;
  const s=new T.Shape();
  s.moveTo(-h+r,-h);s.lineTo(h-r,-h);s.quadraticCurveTo(h,-h,h,-h+r);
  s.lineTo(h,h-r);s.quadraticCurveTo(h,h,h-r,h);
  s.lineTo(-h+r,h);s.quadraticCurveTo(-h,h,-h,h-r);
  s.lineTo(-h,-h+r);s.quadraticCurveTo(-h,-h,-h+r,-h);
  return new T.ShapeGeometry(s,6);
}
const material=(color,roughness=.54,metalness=.06)=>new T.MeshStandardMaterial({color,roughness,metalness});
function unpack(table,bytes){
  let offset=0;
  const geometries=table.map(([count,n])=>{
    const p=new Float32Array(new Int16Array(bytes,offset,count));
    offset+=2*count;
    for(let i=0;i<count;i++)p[i]*=.005;
    const triangles=new Uint16Array(bytes,offset,n);
    offset+=2*n;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));
    g.setIndex(new T.BufferAttribute(triangles,1));
    g.computeVertexNormals();
    return g;
  });
  if(offset!==bytes.byteLength)throw Error('Wuji mesh length mismatch');
  return geometries;
}

export function studio(view,id,initial){
  const s=initial.scene;
  const world=new T.Scene(),renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.PerspectiveCamera(25,1,3,2200);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.rotateSpeed=.62;controls.zoomSpeed=.75;
  controls.minDistance=132;controls.maxDistance=1420;
  world.add(new T.HemisphereLight(0xf6f9ff,0xc0d4ec,1.72));
  function light(x,y,z,color,power){
    const l=new T.DirectionalLight(color,power);
    l.position.set(x,y,z);world.add(l);return l;
  }
  const key=light(-150,-210,350,0xfff7ec,2.15);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-150,right:150,top:155,bottom:-155,near:120,far:710});
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.27;key.shadow.bias=-.00017;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  light(135,120,195,0xc8e2ff,2.2);light(120,-250,54,0xffffff,.82);
  light(-60,180,-60,0xa5e9df,.67);
  const meshes=unpack(s.table,initial.mesh),parts=[null];
  const mat={
    matte_black:material(0x354456,.62,.43),metal_silver:material(0x93a4b3,.59,.6),
    soft_rubber:material(0x202b39,.68),sensor_pad:material(0xece3d8,.87),
    visual_black_shell:material(0x465769,.49,.36),pad:material(0xb4c4cd,.67),
    MatteGraphiteGrayNail:material(0x536271,.42,.3)
  };
  const body=material(0x10171d,.4),cube=rounded(18.82,1.12),tile=sticker();
  const inks=[[0xff812b,0xe82932],[0x01bb71,0x1267fe],[0xffd221,0xf8fcff]].map(pair=>pair.map(c=>material(c,.45,.01)));
  const pads=[],padGeo=new T.SphereGeometry(7,28,18);
  function add(part,geometry,m){
    const v=new T.Mesh(geometry,m);
    v.castShadow=v.receiveShadow=true;part.add(v);return v;
  }
  const outward=new T.Vector3(0,0,1);
  for(const b of s.bodies){
    const piece=new T.Group();
    piece.name=b.name;parts.push(piece);world.add(piece);piece.matrixAutoUpdate=false;
    if(!b.home)continue;
    const p=new T.Vector3(...b.home).multiplyScalar(19.12);
    add(piece,cube,body).position.copy(p);
    b.home.forEach((val,k)=>{
      if(!val)return;
      const norm=new T.Vector3().setComponent(k,val);
      const patch=add(piece,tile,inks[k][+(val>0)]);
      patch.position.copy(p).addScaledVector(norm,9.49);
      patch.quaternion.setFromUnitVectors(outward,norm);patch.castShadow=false;
    });
  }
  for(const x of s.shapes){
    let geometry=meshes[x.geo];
    if(x.cylinder){
      const [r,h]=x.cylinder;
      geometry=new T.CylinderGeometry(r,r,2*h,24).rotateX(Math.PI/2);
    }
    if(x.pad)geometry=padGeo;
    const [w,a,b,c]=x.q;
    const v=add(parts[x.body],geometry,x.pad?mat.pad.clone():mat[x.material]);
    v.position.fromArray(x.x);v.quaternion.set(a,b,c,w).normalize();
    if(x.pad)pads.push(v);
  }
  const root=view.parentElement,focus=root.querySelector('.dex-close');
  const draw=()=>renderer.render(world,camera);
  let close=false,base=0;
  function distance(){
    return (close?117:224)/(2*Math.tan(camera.fov*Math.PI/360))*Math.max(1,(close?1.03:1.32)/camera.aspect);
  }
  function home(){
    controls.target.set(0,0,close?0:-17);
    const az=(close?26:8)*Math.PI/180,el=(close?30:21)*Math.PI/180;
    base=distance();
    camera.position.set(Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)).multiplyScalar(base).add(controls.target);
    controls.update();draw();
  }
  function pose(frame){
    const {pos,rot,forces}=frame;
    for(let i=1;i<parts.length;i++){
      const p=i*3,r=i*9,part=parts[i];
      part.matrix.set(rot[r],rot[r+1],rot[r+2],pos[p]*1000,
        rot[r+3],rot[r+4],rot[r+5],pos[p+1]*1000,
        rot[r+6],rot[r+7],rot[r+8],pos[p+2]*1000,0,0,0,1);
      part.matrixWorldNeedsUpdate=true;
    }
    pads.forEach((p,i)=>p.material.emissive.setHex(0xff5217).multiplyScalar(Math.min(1.25,(forces?.[i]??0)*.14)));
    draw();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!base)return home();
    const f=distance()/base;base=distance();
    camera.position.sub(controls.target).multiplyScalar(f).add(controls.target);controls.update();draw();
  }
  controls.addEventListener('change',draw);
  if(focus)focus.onclick=()=>{close=!close;focus.setAttribute('aria-pressed',String(close));home()};
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();pose(initial);
  return {pose,home,destroy(){
    observer.disconnect();controls.dispose();key.shadow.dispose();
    world.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
