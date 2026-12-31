import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const V=(...a)=>new T.Vector3(...a);
const flatten=(a,at)=>a.subarray(at,at+3);
const material=(color,roughness=.65,metalness=.05)=>new T.MeshStandardMaterial({color,roughness,metalness});
function backdrop(){
  const e=document.createElement('canvas');
  e.width=16;e.height=512;
  const c=e.getContext('2d'),g=c.createLinearGradient(0,0,0,e.height);
  g.addColorStop(0,'#233f48');g.addColorStop(.6,'#568189');g.addColorStop(1,'#233e44');
  c.fillStyle=g;c.fillRect(0,0,e.width,e.height);
  const texture=new T.CanvasTexture(e);texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function solid(m,id){
  const at=3*m.mesh_vertadr[id],face=3*m.mesh_faceadr[id];
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(m.mesh_vert.slice(at,at+3*m.mesh_vertnum[id]),3));
  g.setIndex(new T.BufferAttribute(new Uint32Array(m.mesh_face.subarray(face,face+3*m.mesh_facenum[id])),1));
  g.computeVertexNormals();
  return g;
}

function assembly(scene,m){
  const mesh=new Map(),materials=new Map();
  const bodies=Array.from({length:m.nbody},()=>new T.Group());
  scene.add(...bodies);
  const plates=Array.from({length:26},(_,i)=>bodies[m.bodies.indexOf('plate'+i)]);
  const finish=(key,...args)=>{
    if(!materials.has(key))materials.set(key,material(...args));
    return materials.get(key);
  };
  function geom(i,name,type,s){
    const key=type===7?'mesh'+m.geom_dataid[i]:type+'-'+s.join('/');
    if(mesh.has(key))return mesh.get(key);
    let g;
    if(type===7)g=solid(m,m.geom_dataid[i]);
    else if(type===6)g=new T.BoxGeometry(s[0]*2,s[1]*2,s[2]*2);
    else if(type===5)g=new T.CylinderGeometry(s[0],s[0],s[1]*2,56).rotateX(Math.PI/2);
    else if(type===3)g=new T.CapsuleGeometry(s[0],s[1]*2,6,20).rotateX(Math.PI/2);
    else if(type===2)g=new T.SphereGeometry(s[0],14,10);
    else throw Error('Unsupported geom '+name+' · '+type);
    mesh.set(key,g);
    return g;
  }
  function surface(i,name,body){
    if(body.startsWith('plate'))return finish('china',0xe4eef5,.3,.04);
    if(body==='sponge'){
      if(name.startsWith('scrub_'))return finish('scour',0x16a192,.87);
      return finish('soap',0xffbf24,.85);
    }
    if(!m.geom_bodyid[i]){
      if(name.startsWith('mixer'))return finish('tap',0xc1d4db,.18,.46);
      if(name.startsWith('extra'))return finish('porcelain',0xabc5d2,.49,.1);
      if(name==='sink_floor'||name==='rear_floor')return finish('steel',0x7999ad,.57,.22);
      if(name.includes('low'))return finish('sides',0x486678,.57,.29);
      return finish('rim',0xa5c1c8,.36,.28);
    }
    if(name.includes('nail')||name.includes('thumb_mount'))return finish('grip',0xffb459,.26,.5);
    if(name.startsWith('l_')||name.startsWith('r_')){
      if(name.includes('tip_sensor'))return finish('tip',0x131d25,.85);
      if(name.includes('abd')||name.includes('proximal'))return finish('hinge',0x394754,.49,.15);
      return finish('hands',0xd8e3e6,.45,.16);
    }
    const mat=m.geom_matid[i],rgba=mat<0?m.geom_rgba.slice(i*4,i*4+4):m.mat_rgba.slice(mat*4,mat*4+4);
    if(rgba[0]<.48||body.includes('head'))return finish('shell',0x192632,.31,.23);
    return finish('G1',0xcbd9df,.38,.36);
  }
  for(let i=0;i<m.ngeom;i++){
    const name=m.geoms[i],b=m.geom_bodyid[i],type=m.geom_type[i],body=m.bodies[b];
    // Hide G1's proxy capsules but retain both complete hands and the physical thumb pick.
    if(b&&type!==7&&body!=='sponge'&&!body.startsWith('plate'))continue;
    const item=new T.Mesh(geom(i,name,type,flatten(m.geom_size,3*i)),surface(i,name,body));
    item.castShadow=b!==0;
    item.receiveShadow=true;
    if(name==='head_link')item.material.side=T.DoubleSide;
    item.position.fromArray(m.geom_pos,3*i);
    const a=4*i,q=m.geom_quat;
    item.quaternion.set(q[a+1],q[a+2],q[a+3],q[a]);
    item.updateMatrix();item.matrixAutoUpdate=false;
    bodies[b].add(item);
  }
  const face=new T.CircleGeometry(.08998,64),ring=new T.RingGeometry(.084,.086,72);
  const films=plates.map((body,j)=>{
    const texture=new T.DataTexture(new Uint8Array(141*141*4),141,141);
    texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearFilter;
    texture.colorSpace=T.SRGBColorSpace;
    const layer=new T.Mesh(face,new T.MeshStandardMaterial({map:texture,roughness:.51}));
    const lip=new T.Mesh(ring,new T.MeshBasicMaterial({color:0x377298}));
    layer.receiveShadow=true;layer.position.z=.00201;lip.position.z=.002065;
    body.add(layer,lip);
    let old;
    return (frame,active)=>{
      lip.material.color.setHex(active?0xf17635:0x377298);
      if(!frame||frame===old)return;
      old=frame;
      const buf=texture.image.data;
      for(let px=0;px<frame.length;px++){
        const u=Math.min(1,frame[px]/116),k=4*px;
        buf[k]=235-u*133;buf[k+1]=244-u*202;buf[k+2]=245-u*217;buf[k+3]=255;
      }
      texture.needsUpdate=true;
    };
  });
  const points=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshBasicMaterial({
    transparent:true,opacity:.91,depthTest:false,depthWrite:false}),60);
  points.frustumCulled=false;points.renderOrder=3;
  scene.add(points);
  const mark=new T.Object3D(),keyLight=new T.Color();
  const active=new T.Vector3();
  function apply(f,showPoints){
    const {xyz,mat}=f.pose;
    const j=Math.max(0,Math.min(f.data.stage,18));
    for(let i=0;i<bodies.length;i++){
      const o=bodies[i],k=i*9,a=i*3;
      o.matrixAutoUpdate=false;
      o.matrix.set(mat[k],mat[k+1],mat[k+2],xyz[a],
                   mat[k+3],mat[k+4],mat[k+5],xyz[a+1],
                   mat[k+6],mat[k+7],mat[k+8],xyz[a+2],0,0,0,1);
      o.matrixWorldNeedsUpdate=true;
    }
    films.forEach((update,i)=>update(f.films[i],i===j));
    active.setFromMatrixPosition(plates[j].matrix);
    points.count=0;
    if(showPoints)for(const [plate,hand,force,x,y,z] of f.data.contacts){
      if(plate>18)continue;
      const n=points.count++;
      mark.position.set(x,y,z);
      mark.scale.setScalar(.0019+Math.min(.0048,.00122*Math.sqrt(force)));
      mark.updateMatrix();
      points.setMatrixAt(n,mark.matrix);
      points.setColorAt(n,keyLight.setHex(hand===16?0x53f5d0:hand===4?0xff7642:0xffdc76));
    }
    if(points.instanceColor)points.instanceColor.needsUpdate=true;
    points.instanceMatrix.needsUpdate=true;
  }
  return {active,apply};
}

export function stage(canvas,m,signal,onOrbit){
  const ctx=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false});
  if(!ctx)throw Error('WebGL 2');
  const renderer=new T.WebGLRenderer({canvas,context:ctx,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.012,9);
  scene.background=backdrop();
  const sky=new T.HemisphereLight(0xe2edff,0xa8c6d4,1.43);
  const key=new T.DirectionalLight(0xfff3df,2.06),rim=new T.DirectionalLight(0xb8deff,1.35);
  key.position.set(1.6,-1.2,2.8);rim.position.set(-1.7,.9,1.9);
  key.target.position.set(.25,0,.75);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.68,right:.68,top:.85,bottom:-.85,near:.7,far:4.5});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00009;key.shadow.normalBias=.001;
  scene.add(sky,key,rim,key.target);
  const model=assembly(scene,m);
  cam.up.set(0,0,1);
  const orbit=new OrbitControls(cam,canvas);
  orbit.minDistance=.11;orbit.maxDistance=3.75;
  orbit.minPolarAngle=.025;orbit.maxPolarAngle=1.83;
  orbit.zoomToCursor=false;orbit.enableDamping=false;
  let mode='work',paused=false,alive=true,shown=false;
  const refresh=()=>{if(alive&&shown&&!paused)renderer.render(scene,cam)};
  const resize=()=>{
    if(!alive)return;
    const bounds=canvas.getBoundingClientRect();
    if(bounds.width<1||bounds.height<1)return;
    renderer.setSize(bounds.width,bounds.height,false);
    cam.aspect=bounds.width/bounds.height;cam.updateProjectionMatrix();
    refresh();
  };
  function camera(name){
    mode=name;
    const target=V(.225,.059,.852);
    let pos=V(1.04,-.52,1.36);
    if(name==='hand'){target.set(.367,.01,.705);pos.set(.71,-.267,.987)}
    if(name==='rear'){target.set(.381,.123,.71);pos.set(.42,.125,1.64)}
    if(name==='full'){target.set(.128,.011,.591);pos.set(1.67,-1.63,1.23)}
    if(name==='follow'){target.copy(model.active);pos.copy(target).add(V(.29,-.27,.28))}
    cam.position.copy(pos);
    orbit.target.copy(target);
    orbit.update();
    refresh();
  }
  orbit.addEventListener('start',()=>{
    if(mode==='follow'){mode='custom';onOrbit?.()}
  });
  orbit.addEventListener('change',refresh);
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  resize();camera('work');
  function paint(frame,dots){
    model.apply(frame,dots);
    shown=true;
    if(mode==='follow'){
      paused=true;
      const delta=model.active.clone().sub(orbit.target);
      orbit.target.copy(model.active);cam.position.add(delta);
      orbit.update();paused=false;
    }
    refresh();
  }
  signal.addEventListener('abort',()=>{
    alive=false;observer.disconnect();orbit.dispose();
    const used=new Set();
    const release=obj=>{if(obj&&!used.has(obj)){used.add(obj);obj.dispose()}};
    scene.traverse(o=>{release(o.geometry);release(o.material?.map);release(o.material);if(o.isInstancedMesh)release(o)});
    release(scene.background);
    key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {paint,camera};
}
