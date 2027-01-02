import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {exact} from '../jepa2265/simulation.js';
import {data} from './hashes.js';

async function geometry(signal){
  const stream=(await fetch(new URL('./sedan.bin',import.meta.url),{signal})).body;
  const {buffer}=await exact(stream.pipeThrough(new DecompressionStream('gzip')),...data.scene);
  const input=new DataView(buffer);let offset=0;
  const read=()=>{offset+=4;return input.getUint32(offset-4,true)};
  return Array.from({length:3},()=>Array.from({length:read()},()=>{
    const id=read(),n=read(),count=read(),geo=new T.BufferGeometry();
    const interleaved=new T.InterleavedBuffer(new Float32Array(buffer,offset,6*n),6);
    geo.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0));
    geo.setAttribute('normal',new T.InterleavedBufferAttribute(interleaved,3,3));
    offset+=24*n;
    geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer,offset,count),1));
    offset+=2*(count+count%2);
    return {id,geo};
  }));
}

export async function scene(canvas,select,signal){
  const [shell,rim,tire]=await geometry(signal);
  if(signal.aborted)return;
  const world=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.04,160);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setClearColor(0xc6d9df);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const orbit=new OrbitControls(camera,canvas);
  orbit.maxPolarAngle=1.48;orbit.minDistance=1.4;orbit.maxDistance=45;orbit.enablePan=false;
  const sky=new T.HemisphereLight(0xeaf6ff,0x989eaa,1.95);
  sky.position.set(0,0,1);world.add(sky);
  const sun=new T.DirectionalLight(0xfff2d7,2.25);
  sun.position.set(12,2,20);sun.target.position.set(4,5,0);
  sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.5,far:60});
  sun.shadow.bias=-.00022;sun.shadow.normalBias=.016;
  world.add(sun,sun.target);
  const objects=new Map();
  function material(hex){
    if(!objects.has(hex))objects.set(hex,new T.MeshStandardMaterial({color:hex,roughness:.43,metalness:.13}));
    return objects.get(hex);
  }
  function part(parent,geom,color,shadow=true){
    const mesh=new T.Mesh(geom,material(color));mesh.receiveShadow=true;mesh.castShadow=shadow;
    parent.add(mesh);return mesh;
  }
  const cube=new T.BoxGeometry();
  function box(x,y,z,w,h,d,color,parent=world,shadow=false){
    const mesh=part(parent,cube,color,shadow);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);return mesh;
  }
  function group(parent){const g=new T.Group();parent.add(g);return g}
  const fleet=[0xef662e,0x5b839d,0xc1c8cf].map((paint,i)=>{
    const body=group(world),colors=[0,paint,0x222a32,0xbfc0c2,0x243846,0x161f2a,0xfff5d4,0xffdf9c,0xcc2408];
    for(const {id,geo} of shell)part(body,geo,colors[id]||0xc9cfcf);
    for(const k of [-1,1])box(.75,k*1.01,.88,.24,.16,.15,paint,body,true);
    const wheels=[1,-1,1,-1].map((side,j)=>{
      const wheel=group(world),model=group(wheel);
      model.scale.y=side;
      for(const {geo} of rim)part(model,geo,0xbabfc4);
      for(const {geo} of tire)part(model,geo,0x22262a);
      if(!i)box(0,.105,.237,.035,.006,.046,0xffad54,model);
      wheel.position.set(j<2?1.355:-1.421,.797*side,.32);
      return wheel;
    });
    return {body,wheels};
  });
  box(3,5,-.07,120,100,.12,0x535c61);
  box(3,-9,.045,120,18,.14,0xc6c4bb);
  for(let i=-21;i<=28;i++){
    box(i,-.1,.086,.976,.19,.144,0xe2dfd1);
    if(i%2===0)box(i,-3,.116,.013,5.57,.003,0x999892);
    if(i%3===0)box(i,6.61,.001,1.67,.1,.005,0xdbdcd1);
  }
  for(const y of [-1.3,-2.5,-3.7])box(3,y,.116,60,.016,.005,0xa3a29d);
  box(3,-6,.15,60,3,.09,0x759985);
  const target=group(world);
  box(.5,1.25,.002,1,2.48,.006,0x3c7467,target);
  for(const y of [.045,2.455])box(.5,y,.01,1,.063,.006,0xb5f2db,target);
  const edges=[0,1].map(()=>box(0,1.25,.01,.069,2.48,.008,0xb5f2db));
  const mark=document.createElement('canvas');mark.height=mark.width=192;
  const pen=mark.getContext('2d');pen.lineWidth=10;pen.strokeStyle='#defff0';pen.fillStyle='#defff0';
  pen.beginPath();pen.roundRect(11,11,170,170,32);pen.stroke();pen.font='bold 142px sans-serif';
  pen.textAlign='center';pen.fillText('P',96,145);
  const decal=new T.CanvasTexture(mark);
  const sign=new T.Mesh(new T.PlaneGeometry(1.15,1.15),new T.MeshBasicMaterial({map:decal,transparent:true}));
  world.add(sign);
  let L=0,post=null,key='',manual=false;
  function draw(){renderer.render(world,camera)}
  function setCamera(){
    if(!post)return;
    const [x,y,a]=post.state;
    const ratio=Math.max(.6,camera.aspect);
    const wheel=select.value==='wheel',over=select.value==='above';
    let focus,dir,dist;
    if(wheel){
      focus=new T.Vector3().fromArray(post.bodies,18);
      dir=new T.Vector3(Math.sin(a)+.45*Math.cos(a),-Math.cos(a)+.45*Math.sin(a),.29);
      dist=2.9;
    }else{
      // Fit the moving Sedan and both ends of the target in every frame.
      const low=Math.min(-.85,x-2.85),high=Math.max(L+.85,x+2.85);
      const rear=Math.max(3.3,y+2.66);
      focus=new T.Vector3((low+high)/2,(rear-.68)/2,.47);
      dir=over?new T.Vector3(0,-.001,1):new T.Vector3(.11,-.58,1);
      dist=Math.max((high-low)/ratio,rear+.9)*1.91+.9;
    }
    const delta=focus.clone().sub(orbit.target);
    if(manual)camera.position.add(delta);
    else camera.position.copy(focus).addScaledVector(dir.normalize(),dist);
    orbit.target.copy(focus);orbit.update();draw();
  }
  orbit.addEventListener('change',draw);orbit.addEventListener('start',()=>manual=true);
  select.onchange=()=>{manual=false;setCamera()};
  const observer=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();setCamera();
  });
  observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();
    world.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    decal.dispose();sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return (s,config)=>{
    if(key!==config.pose.join(',')){
      key=config.pose.join(',');L=config.pose[0];target.scale.x=L;edges[1].position.x=L;
      sign.position.set(.5*L,1.25,.016);
      for(const [i,x] of [[1,-2.46],[2,L+2.46]]){
        fleet[i].body.position.set(x,1.11,.21);
        for(const [j,w] of fleet[i].wheels.entries())w.position.set(x+(j<2?1.355:-1.421),1.11+(j%2?-.797:.797),.32);
      }
      manual=false;
    }
    const place=(g,i)=>{g.position.fromArray(s.bodies,i);g.quaternion.fromArray(s.bodies,i+3)};
    place(fleet[0].body,0);fleet[0].wheels.forEach((w,i)=>place(w,7+11*i));
    post=s;setCamera();
  };
}
