// Both views use one camera and world coordinates. Only the reference root
// drives the follow camera, so the simulated G1's drift remains visible.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function meshes({parts},buf){
  const items=[];
  let p=0;
  for(const [body,name,dark,offset,n,m] of parts){
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.BufferAttribute(new Float32Array(buf,p,n*3),3));p+=12*n;
    shape.setIndex(new T.BufferAttribute(new Uint16Array(buf,p,m*3),1));p=(p+6*m+3)&~3;
    shape.translate(...offset);shape.computeVertexNormals();shape.computeBoundingSphere();
    items.push({shape,body,name,dark});
  }
  if(p!==buf.byteLength)throw Error('Invalid geometry');
  return items;
}

function ground(){
  const geo=new T.PlaneGeometry(400,400);
  const mat=new T.ShaderMaterial({
    vertexShader:`varying vec2 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xy;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec2 world;
      uniform vec2 origin;
      float line(vec2 p){
        vec2 w=max(fwidth(p),vec2(.0001));
        vec2 d=abs(fract(p-.5)-.5)/w;
        return (1.-min(min(d.x,d.y),1.))*(1.-smoothstep(.15,.85,max(w.x,w.y)));
      }
      void main(){
        float fade=1.-smoothstep(.7,5.5,length(world-origin));
        float grid=(.035*line(world*4.)+.032*line(world))*fade;
        vec3 c=mix(vec3(.085,.105,.106),vec3(.166,.211,.219),fade);
        gl_FragColor=vec4(c+vec3(grid),1.);
      }`,
    uniforms:{origin:{value:new T.Vector2()}}
  });
  return new T.Mesh(geo,mat);
}

function shadow(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),r=ctx.createRadialGradient(48,48,1,48,48,47);
  r.addColorStop(0,'#000d');r.addColorStop(.3,'#0009');r.addColorStop(.74,'#0002');r.addColorStop(1,'#0000');
  ctx.fillStyle=r;ctx.fillRect(0,0,96,96);return new T.CanvasTexture(c);
}
const metal=(color,metalness=.18)=>new T.MeshStandardMaterial({color,roughness:.45,metalness});
function doll(parts,blue,texture){
  const group=new T.Group(),bodies=Array.from({length:31},()=>new T.Group());
  const mats=[metal(blue?0x70bcf1:0xe6ebee),metal(blue?0x133759:0x21272f,.24)];
  const ghost=new T.MeshBasicMaterial({color:0x58c8ff,opacity:.27,transparent:true,depthWrite:false});
  const pieces=parts.map(({shape,body,name,dark})=>{
    const part=new T.Mesh(shape,mats[dark]);
    part.name=name;part.userData.dark=dark;
    bodies[body].add(part);return part;
  });
  group.add(...bodies);
  const spot=new T.Mesh(new T.SphereGeometry(.033,20,14),new T.MeshBasicMaterial({
    color:blue?0xb4ebff:0xff773f,transparent:true,depthTest:false,depthWrite:false}));
  spot.renderOrder=5;group.add(spot);
  const halo=new T.Mesh(new T.SphereGeometry(.047,20,14),new T.MeshBasicMaterial({
    color:blue?0x64ceff:0xff8d4c,transparent:true,opacity:.35,depthTest:false,depthWrite:false}));
  spot.add(halo);
  const shadows=[1,7,13].map((body,i)=>{
    const plane=new T.Mesh(new T.PlaneGeometry(i?.55:1.25,i?.30:1.05),new T.MeshBasicMaterial({
      map:texture,transparent:true,depthWrite:false}));
    plane.renderOrder=-2;group.add(plane);return {plane,body};
  });
  const v=new T.Vector3();
  return {
    group,
    translucent(on){
      for(const part of pieces)part.material=on?ghost:mats[part.userData.dark];
      for(const {plane} of shadows)plane.visible=!on;
    },
    pose(p,j,mark){
      for(let i=1;i<bodies.length;i++){
        const n=7*i,b=bodies[i];
        b.position.fromArray(p,n);b.quaternion.set(p[n+4],p[n+5],p[n+6],p[n+3]);
      }
      for(const {plane,body} of shadows){
        const {position:r,quaternion:q}=bodies[body];
        v.set(1,0,0).applyQuaternion(q);
        plane.position.set(r.x+.032*v.x,r.y+.032*v.y,.001);
        plane.rotation.z=Math.atan2(v.y,v.x);
        plane.material.opacity=body===1?.38:Math.max(.08,1.05-2.1*r.z);
      }
      spot.position.copy(bodies[j+2].position);spot.visible=mark;
    },
    dispose(){for(const m of [...mats,ghost])m.dispose()}
  };
}

export function stage(canvas,info,signal){
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.7,devicePixelRatio||1));
  const scene=new T.Scene(),floor=ground(),parts=meshes(info.scene,info.buf),texture=shadow();
  const ref=doll(parts,true,texture),actual=doll(parts,false,texture);
  scene.background=new T.Color(0x161b1b);
  const fill=new T.HemisphereLight(0xf4fbff,0xa1b7c2,1.45);
  fill.position.set(0,0,10);
  const key=new T.DirectionalLight(0xfff6ec,2.12),back=new T.DirectionalLight(0xc6e7ff,2.52);
  key.position.set(3,-4,6);back.position.set(-4,3,4);
  scene.add(floor,ref.group,actual.group,key,back,fill);
  const camera=new T.PerspectiveCamera(35,1,.025,120);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=1.1;orbit.maxDistance=13;orbit.maxPolarAngle=Math.PI*.496;orbit.enablePan=false;
  let w=1,h=1,state=info.initial,mode='pair',frame=0,lastX=NaN,lastY=NaN;
  const offset=new T.Vector3();
  function request(){
    if(!frame&&!signal.aborted)frame=requestAnimationFrame(draw);
  }
  function draw(){
    frame=0;
    if(!w||!h||signal.aborted)return;
    const split=mode==='pair',half=split?Math.floor(w/2):w;
    camera.aspect=half/h;
    camera.fov=35*Math.max(1,Math.min(1.52,.65/camera.aspect));
    camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    const pane=(x,width)=>{
      renderer.setViewport(x,0,width,h);renderer.setScissor(x,0,width,h);
      renderer.render(scene,camera);
    };
    ref.group.visible=mode!=='only';actual.group.visible=!split;
    pane(0,half);
    if(split){
      ref.group.visible=false;actual.group.visible=true;
      pane(half,w-half);
    }
    renderer.setScissorTest(false);
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();
    w=Math.max(1,Math.round(rect.width));h=Math.max(1,Math.round(rect.height));
    renderer.setSize(w,h,false);request();
  }
  function home(){
    const [x,y]=state.ref;
    lastX=x;lastY=y;
    orbit.target.set(x,y,.803);
    camera.position.set(x+2.94,y-1.27,1.32);orbit.update();
    request();
  }
  function update(s,j,mark,layout){
    if(layout!==mode){mode=layout;ref.translucent(mode==='overlay')}
    state=s;
    const [x,y]=s.ref;
    if(!Number.isFinite(lastX))home();
    offset.set(x-lastX,y-lastY,0);lastX=x;lastY=y;
    camera.position.add(offset);orbit.target.add(offset);
    floor.position.set(x,y,0);floor.material.uniforms.origin.value.set(x,y);
    ref.pose(s.left,j,mark);actual.pose(s.right,j,mark);request();
  }
  orbit.addEventListener('change',request);
  const ro=new ResizeObserver(resize);ro.observe(canvas);
  signal.addEventListener('abort',()=>{
    ro.disconnect();cancelAnimationFrame(frame);orbit.dispose();
    const resources=new Set([texture]);
    scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material)});
    resources.forEach(r=>r.dispose());ref.dispose();actual.dispose();renderer.dispose();
    renderer.forceContextLoss();
  },{once:true});
  resize();home();
  return {update,home};
}
