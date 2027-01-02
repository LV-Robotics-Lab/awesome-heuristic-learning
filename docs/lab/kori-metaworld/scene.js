import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function material({i,body},task){
  let color=0x34485b,metalness=.16,roughness=.48;
  if(i===0)color=0x233744;
  if(i===1){color=0xc4cdd0;roughness=.75}
  if(i===2)color=0x8c9ea4;
  if(i>=4&&i<=7)color=0x8fa6ae;
  if(body.startsWith('right_')||body==='head'){
    color=body==='right_hand'?0x343941:0xcf452e;
    metalness=.21;roughness=.34;
  }
  if(i===29)color=0x5e6c7e;
  if(i===31||i===33){color=0x24343d;roughness=.72}
  if(i>=36){
    if(task.startsWith('stick')){
      color=i===36?0xffa128:i===39?0x158880:0x36465b;
      metalness=i===36?.08:.29;
    }else if(task.startsWith('peg')){
      color=i===36?0xffb33d:i===37?0x1f444a:0x157978;
    }else if(task==='assembly'||task==='disassemble'){
      color=i===37?0xe98426:i===49?0x087571:0x384e5d;
      metalness=.37;
    }else if(task==='box-close')color=i===36?0x245a67:i===42?0xe18b31:0xffc36a;
    else color=i===36?0xf79022:i===38?0x36465b:0x388682;
  }
  return new T.MeshStandardMaterial({color,metalness,roughness});
}

function shape(part,meshes){
  const {type,mesh,size}=part;
  if(type===0)return new T.PlaneGeometry(9,9);
  if(type===6)return new T.BoxGeometry(...size.map(v=>2*v));
  if(type===5)return new T.CylinderGeometry(size[0],size[0],size[1]*2,48).rotateX(Math.PI/2);
  if(type===7){
    const {xyz,faces}=meshes[mesh],g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setIndex(new T.BufferAttribute(new Uint32Array(faces),1));
    g.computeVertexNormals();return g;
  }
  throw Error('Unrecognized Sawyer geometry '+type);
}
function dispose(root){
  root.traverse(item=>{item.geometry?.dispose();item.material?.dispose()});
}

export function studio(canvas,signal){
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true});
  scene.background=new T.Color(0x233744);
  scene.fog=new T.Fog(0x233744,2.2,5.2);
  renderer.setPixelRatio(Math.min(1.8,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const camera=new T.PerspectiveCamera(34,1,.009,9);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=true;controls.maxPolarAngle=1.52;
  controls.minDistance=.105;controls.maxDistance=3.2;
  const light=new T.DirectionalLight(0xfff2db,2.12);
  light.position.set(.62,.98,1.52);light.castShadow=true;
  light.target.position.set(0,.6,0);
  Object.assign(light.shadow.camera,{left:-.94,right:.94,top:.84,bottom:-.84,near:.36,far:2.9});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.00014;light.shadow.normalBias=.00045;
  const fill=new T.DirectionalLight(0xd9eafa,1.12);fill.position.set(-.8,-.39,.71);
  const hardware=new T.Group();
  scene.add(light,light.target,fill,new T.HemisphereLight(0xf1f7ff,0x7b858c,1.32),hardware);
  const grid=new T.GridHelper(1.4,28,0x436675,0x436675);
  grid.rotation.x=Math.PI/2;grid.position.set(0,.6,.00017);
  grid.material.transparent=true;grid.material.opacity=.14;
  scene.add(grid);
  // A small reticle marks the exact 3-D goal. The acceptance rules
  // differ by task, so its radius never represents a tolerance.
  const marker=new T.Group(),ring=(r,w,color)=>new T.Mesh(new T.TorusGeometry(r,w,8,56),
    new T.MeshBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false,opacity:.92}));
  marker.add(ring(.014,.0022,0x046f52),ring(.014,.001,0x9dffcb),ring(.002,.0015,0x046f52));
  marker.children.forEach((o,i)=>o.renderOrder=3+i);
  const stem=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({color:0x16896d,dashSize:.009,gapSize:.006}));
  const foot=new T.Mesh(new T.RingGeometry(.027,.031,48),new T.MeshBasicMaterial({color:0x048565}));
  const command=ring(.009,.00145,0xfee284);
  command.renderOrder=9;
  scene.add(marker,stem,foot,command);
  let task,frame,event,mode='work';
  const stick=()=>task.startsWith('stick'),peg=()=>task.startsWith('peg');
  function render(){
    if(!task)return;
    marker.quaternion.copy(camera.quaternion);command.quaternion.copy(camera.quaternion);
    renderer.render(scene,camera);
  }
  controls.addEventListener('change',render);
  function home(){
    if(!task)return;
    const wide=mode==='arm',top=mode==='top',close=mode==='grip';
    const shelf=task==='shelf-place',nut=task==='assembly'||task==='disassemble';
    const [x,y,z]=wide?[0,.46,.27]:stick()?[.16,.565,.126]:peg()?[-.09,.557,.12]:shelf?[0,.7,.211]:
      nut?[.062,.685,.115]:[0,.665,.134];
    controls.target.set(x,y,z);
    let delta=wide?[.94,.95,.74]:top?[0,.001,1.11]:stick()?[.51,-.82,.49]:
      peg()?[.62,.93,.43]:shelf?[.65,-.89,.51]:nut?[.57,.69,.64]:[.72,.62,.61];
    if(close){
      delta=shelf?[.35,-.29,.13]:[.37,.24,.16];
      if(event)controls.target.fromArray(event.obs);
    }
    camera.position.set(...delta).multiplyScalar(Math.max(1,(wide||stick()||peg()?1.35:1.12)/camera.aspect)).add(controls.target);
    controls.update();render();
  }
  function prepare(kind,{parts,meshes}){
    if(task===kind)return;
    dispose(hardware);hardware.clear();
    for(const part of parts){
      const item=new T.Mesh(shape(part,meshes),material(part,kind));
      item.castShadow=part.i!==0;item.receiveShadow=true;item.matrixAutoUpdate=false;
      hardware.add(item);
    }
    task=kind;frame=null;
    home();
  }
  function update(e,view){
    const v=e.frame;
    const changed=v!==frame;
    if(changed){
      hardware.children.forEach((node,j)=>{
        const i=12*j;
        node.matrix.set(v[i+3],v[i+4],v[i+5],v[i],v[i+6],v[i+7],v[i+8],v[i+1],v[i+9],v[i+10],v[i+11],v[i+2],0,0,0,1);
        node.matrixWorldNeedsUpdate=true;
      });
      frame=v;
    }
    const goal=e.obs.slice(-3);
    if(!marker.position.equals(new T.Vector3(...goal))){
      marker.position.fromArray(goal);foot.position.set(goal[0],goal[1],.0004);
      stem.geometry.dispose();
      stem.geometry=new T.BufferGeometry().setFromPoints([foot.position,marker.position]);
      stem.computeLineDistances();
    }
    const previous=event;
    event=e;
    command.visible=e.marker==='target'||e.marker==='jaws';
    if(e.marker==='target')command.position.fromArray(e.v);
    if(e.marker==='jaws'&&e.target)command.position.fromArray(e.target);
    if(mode!==view){mode=view;home();return}
    if(mode==='grip'&&changed){
      const p=new T.Vector3().fromArray(e.obs);
      camera.position.add(p.clone().sub(controls.target));controls.target.copy(p);
      controls.update();
    }
    if(changed||command.visible||previous?.marker==='target'||previous?.marker==='jaws')render();
  }
  const resize=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);home();
  });
  resize.observe(canvas);
  signal.addEventListener('abort',()=>{
    resize.disconnect();controls.dispose();dispose(scene);
    light.shadow.dispose();renderer.dispose();
  },{once:true});
  return {home,prepare,update};
}
