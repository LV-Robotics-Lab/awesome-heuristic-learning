import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// The Menagerie X2 mesh uses positive, one-based triangles with position,
// texture and normal indices. Apply exactly the XML scale and geom rotation.
function geometry(bytes){
  const v=[null],uv=[null],normal=[null],p=[],t=[],n=[];
  const solid=[],spinning=[];
  for(const row of new TextDecoder().decode(bytes).split('\n')){
    const [name,...fields]=row.trim().split(/\s+/);
    if(name==='v')v.push(fields.map(Number));
    if(name==='vt')uv.push(fields.slice(0,2).map(Number));
    if(name==='vn')normal.push(fields.map(Number));
    if(name==='f'){
      if(fields.length!==3)throw Error('Expected triangular faces');
      // The supplied atlas packs the four blurred propeller discs in the
      // lower right. Fade them so that thrust markers and arms remain legible.
      const disk=fields.every(k=>{
        const [u,v]=uv[Number(k.split('/')[1])];
        return u>.795&&v<.29;
      });
      for(const token of fields){
        (disk?spinning:solid).push(p.length/3);
        const [a,b,c]=token.split('/').map(Number);
        p.push(...v[a]);t.push(...uv[b]);n.push(...normal[c]);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(t,2));
  geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  geo.setIndex(solid.concat(spinning));
  geo.addGroup(0,solid.length,0);
  geo.addGroup(solid.length,spinning.length,1);
  return geo;
}
async function texture(bytes){
  const source=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
  try{
    const map=await new T.TextureLoader().loadAsync(source);
    map.colorSpace=T.SRGBColorSpace;
    return map;
  }finally{URL.revokeObjectURL(source)}
}

const vec=(...p)=>new T.Vector3(...p);
const flat=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
const stroke=(color,opacity)=>new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false});

export async function createScene(canvas,shape,signal){
  const map=await texture(shape.texture);
  if(signal.aborted){map.dispose();return}
  const world=new T.Scene();
  world.fog=new T.FogExp2(0x1c2828,.29);
  const camera=new T.PerspectiveCamera(39,1,.01,13);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.52;controls.maxDistance=3.6;
  controls.maxPolarAngle=Math.PI*.503;
  const render=()=>renderer.render(world,camera);
  const ambient=new T.HemisphereLight(0xf4fcff,0xc8d8e4,2.05);
  ambient.position.set(0,0,1);
  const key=new T.DirectionalLight(0xfff3e1,2.35);key.position.set(2,-3,4);
  const rim=new T.DirectionalLight(0xabdcff,2.9);rim.position.set(-1.7,2,2);
  world.add(ambient,key,rim);
  const floor=new T.Mesh(new T.PlaneGeometry(16,16),new T.MeshBasicMaterial({color:0x283537}));
  const grid=new T.GridHelper(14,70,0x596e70,0x405050);
  grid.rotation.x=Math.PI/2;grid.position.z=.0001;
  const shadow=new T.Group();
  const landing=new T.Group();
  for(let k=1;k<13;k++){
    const pad=new T.Mesh(new T.CircleGeometry(.052+k*.017,48),flat(0x020808,.085));
    pad.position.z=.002;shadow.add(pad);
  }
  for(const [r,color] of [[.26,0x6d948f],[.28,0x93c9b9]]){
    const circle=new T.Mesh(new T.RingGeometry(r-.005,r,64),flat(color,.8));
    circle.position.z=.001;landing.add(circle);
  }
  const mast=new T.Group();
  for(const side of [-1,1]){
    const x=side*.62,y=.49;
    const marks=[vec(x,y,0),vec(x,y,1.45)];
    for(let i=0;i<=14;i++)marks.push(vec(x,y,i*.1),vec(x-side*(i%5===0?.08:.026),y,i*.1));
    mast.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(marks),stroke(0x82aaa7,.66)));
  }
  const ring=new T.Mesh(new T.RingGeometry(.35,.355,100),flat(0x84d4bc,.54));ring.position.z=1;
  const path=new T.Line(new T.BufferGeometry(),stroke(0xff9464,.78));
  path.frustumCulled=false;
  path.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(1201*3),3).setUsage(T.DynamicDrawUsage));
  const body=new T.Group();
  const drone=new T.Mesh(geometry(shape.obj),[
    new T.MeshStandardMaterial({map,roughness:.44,metalness:.09,emissive:0x11151a,side:T.DoubleSide}),
    new T.MeshBasicMaterial({map,transparent:true,opacity:.44,depthWrite:false,side:T.DoubleSide})
  ]);
  drone.scale.setScalar(.01);
  drone.quaternion.set(0,Math.SQRT1_2,Math.SQRT1_2,0);body.add(drone);
  const arrows=shape.sites.map((site,i)=>{
    const arrow=new T.Group();arrow.position.fromArray(site);
    const m=flat(i<2?0xff8854:0x84ebd2,.91);
    const disk=new T.Mesh(new T.RingGeometry(.07,.074,40),m);
    disk.position.z=.006;
    const rod=new T.Mesh(new T.CylinderGeometry(.003,.003,1,8),m);
    const head=new T.Mesh(new T.ConeGeometry(.012,.028,12),m);
    rod.rotation.x=head.rotation.x=Math.PI/2;
    arrow.add(disk,rod,head);body.add(arrow);
    return {arrow,head,rod};
  });
  world.add(floor,grid,landing,shadow,body,path,ring,mast);
  let followed=true,showForce=true,last;
  const target=vec();
  function aim(){
    target.copy(body.position);
    if(followed){
      target.x*=.45;target.z=Math.max(.28,target.z-.018);
    }else target.set(0,0,.65);
    camera.position.add(target).sub(controls.target);
    controls.target.copy(target);
    controls.update();
  }
  function home(follow=true){
    followed=follow;
    camera.position.copy(controls.target).add(follow?vec(.58,-1.02,.56):vec(.42,-2.26,.61));
    aim();render();
  }
  function draw(frame,trail,count){
    const {q,force}=frame;
    last={frame,trail,count};
    body.position.fromArray(q);
    body.quaternion.set(q[4],q[5],q[6],q[3]);
    shadow.position.set(q[0],q[1],0);
    shadow.scale.setScalar(1+q[2]*.3);
    const pos=path.geometry.attributes.position;
    pos.array.set(trail);pos.needsUpdate=true;
    path.geometry.setDrawRange(0,count+1);
    for(const [j,{arrow,head,rod}] of arrows.entries()){
      arrow.visible=showForce&&force[j]>.0001;
      const length=.014*force[j];
      rod.scale.y=length;rod.position.z=.006+length*.5;
      head.position.z=.006+length+.014;
    }
    aim();render();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;
    camera.fov=39+Math.min(12,Math.max(0,1.50-w/h)*18);camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);render();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();home();
  controls.addEventListener('change',render);
  signal.addEventListener('abort',()=>{
    observer.disconnect();controls.dispose();map.dispose();
    world.traverse(o=>{
      o.geometry?.dispose();
      for(const m of [].concat(o.material||[]))m.dispose();
    });
    renderer.dispose();
  },{once:true});
  return {home,draw,force(on){showForce=on;if(last)draw(last.frame,last.trail,last.count)}};
}
