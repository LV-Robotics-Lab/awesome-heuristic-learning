import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function free(root){
  const shapes=new Set(),paints=new Set();
  root.traverse(m=>{
    if(m.geometry)shapes.add(m.geometry);
    if(m.material)paints.add(m.material);
  });
  shapes.forEach(x=>x.dispose());
  paints.forEach(x=>{x.map?.dispose();x.dispose()});
  root.clear();
}

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const turn=(q,a,i)=>q.set(a[i+1],a[i+2],a[i+3],a[i]).normalize();
const metal=(color,r=.45,v=.28)=>new T.MeshStandardMaterial({color,roughness:r,metalness:v});
function add(parent,g,m,pos,shadows=true){
  const child=new T.Mesh(g,m);child.position.copy(pos);
  child.castShadow=shadows;child.receiveShadow=true;parent.add(child);
  return child;
}
function block(parent,mat,pos,size){
  return add(parent,new T.BoxGeometry(...size),mat,V(...pos),false);
}

// The road paint and spectator rails are decorative. Only the course's actual
// rigid bodies determine the position and shape of the bike, rider and gates.
function road(parent){
  const surface=document.createElement('canvas');
  surface.width=surface.height=512;
  const ctx=surface.getContext('2d');
  const pixels=ctx.createImageData(512,512);
  let a=8759;
  for(let i=0;i<pixels.data.length;i+=4){
    a=(1664525*a+1013904223)>>>0;
    const v=53+(a>>>28);
    pixels.data.set([v,v+9,v+12,255],i);
  }
  ctx.putImageData(pixels,0,0);
  ctx.fillStyle='rgba(10,24,29,.5)';ctx.fillRect(0,0,512,1);ctx.fillRect(0,0,1,512);
  const tex=new T.CanvasTexture(surface);tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(20,6);tex.anisotropy=4;
  add(parent,new T.PlaneGeometry(60,18),new T.MeshStandardMaterial({map:tex,roughness:.93}),V(20,0,-.001),false);
  const line=new T.MeshLambertMaterial({color:0xe6f1df});
  const apron=new T.MeshLambertMaterial({color:0x285c5d});
  const paint=new T.MeshLambertMaterial({color:0xe46132});
  const panel=metal(0x273237,.7,.16),white=metal(0x98aea9);
  for(const k of [-1,1]){
    block(parent,apron,[20,k*7.25,-.019],[60,3.5,.04]);
    block(parent,line,[20,k*5.42,-.01],[60,.043,.024]);
    block(parent,line,[20,k*5.24,-.01],[60,.018,.024]);
    block(parent,panel,[20,k*7.8,.36],[60,.15,.72]);
    block(parent,white,[20,k*7.8,.735],[60,.18,.04]);
    block(parent,white,[20,k*7.8,.075],[60,.165,.02]);
    for(let i=-8;i<50;i+=2){
      block(parent,i%10===0?paint:line,[i,k*5.66,-.01],[1.97,.27,.03]);
      block(parent,white,[i,k*7.69,.36],[.025,.02,.62]);
      if(i%10===0)block(parent,paint,[i,k*7.68,.4],[1.9,.035,.12]);
    }
  }
  // A short interrupted datum separates the two halves of the course.
  for(let i=-3;i<43;i+=2)block(parent,line,[i,0,-.007],[.43,.028,.017]);
  for(const x of [0,40])for(let j=0;j<24;j++){
    block(parent,line,[x+.125*(j%2),.125*j-1.4375,-.003],[.124,.124,.009]);
  }
  const stands=metal(0x61787c,.95,.03);
  for(let r=0;r<3;r++){
    block(parent,stands,[20,10.5+r,.1+r*.45],[62,1.05,.7]);
    block(parent,stands,[20,-10.5-r,.1+r*.45],[62,1.05,.7]);
  }
  add(parent,new T.PlaneGeometry(300,300),new T.MeshLambertMaterial({color:0x385155}),V(18,0,-.03),false);
}

// Flatten the tubes and spokes into one draw per body and paint. Mesh vertices
// and triangle indices come straight out of the loaded MjModel.
function part(g,meshes){
  const [x,y,z]=g.size;
  switch(g.kind){
    case 2:return new T.SphereGeometry(x,20,12);
    case 3:return new T.CapsuleGeometry(x,2*y,4,14).rotateX(Math.PI/2);
    case 4:return new T.SphereGeometry(1,26,18).scale(x,y,z);
    case 5:return new T.CylinderGeometry(x,x,2*y,20).rotateX(Math.PI/2);
    case 6:return new T.BoxGeometry(2*x,2*y,2*z);
    case 7:{
      const a=meshes[g.mesh],p=new T.BufferGeometry();
      p.setAttribute('position',new T.BufferAttribute(a.pos,3));
      p.setIndex(new T.BufferAttribute(new Uint32Array(a.ind.buffer,a.ind.byteOffset,a.ind.length),1));
      p.computeVertexNormals();
      return p;
    }
    default:throw Error('Unhandled bike geometry '+g.kind);
  }
}
function join(group){
  if(group.length===1)return group[0];
  const p=[],n=[],f=[];
  for(const g of group){
    const start=p.length/3;
    for(const x of g.attributes.position.array)p.push(x);
    for(const x of g.attributes.normal.array)n.push(x);
    if(g.index)for(const x of g.index.array)f.push(start+x);
    else for(let i=start;i<p.length/3;i++)f.push(i);
    g.dispose();
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(p,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  out.setIndex(f);
  return out;
}
const isPost=g=>/^(gate[1-3]|goal)$/.test(g.name)&&g.size[2]>.6;
function assemble(root,s){
  const bodies=s.robot.map(name=>{const g=new T.Group();g.name=name;root.add(g);return g});
  const batches=new Map();
  for(const g of s.geoms){
    const key=g.body+'/'+g.color.join(',')+(isPost(g)?'/post/'+g.pos[1]:'');
    if(!batches.has(key))batches.set(key,{g,items:[]});
    const shape=part(g,s.meshes);
    shape.applyQuaternion(turn(new T.Quaternion(),g.rot,0)).translate(...g.pos);
    batches.get(key).items.push(shape);
  }
  for(const {g,items} of batches.values()){
    let color=new T.Color().setRGB(g.color[0],g.color[1],g.color[2],T.SRGBColorSpace);
    const gate=/^gate|^goal/.test(g.name);
    if(g.kind===7)color.setRGB(...(g.color[0]>.58?[.76,.79,.82]:[.063,.078,.106]));
    if(gate&&g.color[2]>.74&&g.color[0]<.36)color.setHex(0x146955);
    if(g.name==='frame'&&g.color[1]>.26&&g.color[0]<.22)color.setHex(0x21bfb2);
    if(g.name==='backpack')color.setHex(0xf6713f);
    const material=metal(color,gate?.73:.42,gate?.07:.23);
    const obj=add(bodies[g.body],join(items),material,V());
    if(isPost(g)){
      obj.userData.pole=V(...g.pos);
      material.transparent=true;
    }
  }
  return bodies;
}

export function stage(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.035,135);
  camera.up.set(0,0,1);
  scene.background=new T.Color(0x91aaae);scene.fog=new T.FogExp2(0x91aaae,.045);
  const root=new T.Group();scene.add(root);
  road(scene);
  const sky=new T.HemisphereLight(0xf7feff,0xbdcfc9,1.88);
  sky.position.set(0,0,8);
  const sun=new T.DirectionalLight(0xfff4e2,2.48);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-3.7,right:3.7,top:3.7,bottom:-3.7,near:.2,far:21});
  sun.shadow.normalBias=.006;sun.shadow.bias=-.00017;
  const rim=new T.DirectionalLight(0xd1ecff,1.72);rim.position.set(-2,4,5);
  scene.add(sky,sun,sun.target,rim);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=1.2;orbit.maxDistance=15;
  orbit.maxPolarAngle=Math.PI*.495;
  let custom=false,yaw=0,ready=false,last=null,spec=null,bodies=[],view='side',pack=false;
  const focus=V(),tmp=V(),rot=new T.Quaternion(),lastFocus=V();
  const offset=V(),forward=V();
  const ctr=V(),axis=V(),point=V();
  function paint(){
    if(!ready||signal.aborted)return;
    // Preserve every gate. Only the post directly across the view of the
    // rider fades in the foreground. Its geometry and collision stay unchanged.
    const eye=camera.position;
    axis.copy(orbit.target).sub(eye);axis.z=0;
    const len=axis.lengthSq();
    if(spec)for(const b of bodies){
      if(!/^(gate[1-3]|goal)$/.test(b.name))continue;
      for(const o of b.children){
        if(!o.userData.pole)continue;
        ctr.copy(o.userData.pole).applyQuaternion(b.quaternion).add(b.position).sub(eye);
        ctr.z=0;
        const along=ctr.dot(axis)/len;
        const d=point.copy(ctr).addScaledVector(axis,-along).length();
        const fade=along>0&&along<.93?T.MathUtils.smoothstep(d,.08,.55):1;
        o.material.opacity=.2+.8*fade;
        o.material.depthWrite=fade===1;
      }
    }
    renderer.render(scene,camera);
  }
  orbit.addEventListener('start',()=>{custom=true});
  orbit.addEventListener('change',()=>{if(custom)paint()});
  const resize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(1.75,devicePixelRatio));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();paint();
  };
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  function render(next,from=null,t=1){
    if(!spec||!next)return;
    last=next;
    for(let i=0;i<bodies.length;i++){
      const b=bodies[i];
      if(from&&t<1){
        b.position.fromArray(from.xyz,i*3).lerp(tmp.fromArray(next.xyz,i*3),t);
        turn(b.quaternion,from.quat,i*4).slerp(turn(rot,next.quat,i*4),t);
      }else{
        b.position.fromArray(next.xyz,i*3);turn(b.quaternion,next.quat,i*4);
      }
      if(b.name==='backpack')b.visible=pack;
    }
    const f=bodies[spec.frame];
    const x=forward.set(1,0,0).applyQuaternion(f.quaternion);
    yaw=Math.atan2(x.y,x.x);
    focus.copy(f.position).addScaledVector(x,.41);
    focus.z=Math.max(.48,Math.min(.88,bodies[spec.torso].position.z*.67));
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(tmp.set(4,-4.6,8));
    if(custom){
      camera.position.add(tmp.copy(focus).sub(lastFocus));orbit.target.copy(focus);
    }else{
      const d=Math.max(1,1.24/camera.aspect);
      if(view==='side'){
        offset.set(-1.62,-3.04,1.11).multiplyScalar(d);
        focus.addScaledVector(x,.19);
      }else if(view==='follow'){
        offset.set(-4.3,-.85,1.68).multiplyScalar(d);
        focus.addScaledVector(x,.98);
      }else{
        offset.set(-.02,-2.34,10).multiplyScalar(d);focus.x+=.75;
      }
      if(view!=='track')offset.applyAxisAngle(camera.up,yaw);
      camera.position.copy(focus).add(offset);camera.lookAt(focus);orbit.target.copy(focus);
    }
    lastFocus.copy(focus);ready=true;
    paint();
  }
  signal.addEventListener('abort',()=>{ro.disconnect();orbit.dispose();free(scene);sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss()},{once:true});
  return {
    init(s){free(root);bodies=assemble(root,s);spec={...s,geoms:null,meshes:null};last=null;custom=false;ready=false},
    pack(yes){pack=yes},render,
    camera(mode){view=mode;custom=false;if(last)render(last)}
  };
}