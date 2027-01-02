import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {go2Parts,go2Model} from '../go2/scene.js';

function add(parent,object){parent.add(object);return object}
function floor(scene){
  const c=document.createElement('canvas');c.width=4096;c.height=1024;
  const g=c.getContext('2d');
  g.scale(170,170);g.translate(5,3);
  g.fillStyle='#cfd9de';g.fillRect(-5,-3,24.1,6.1);
  g.fillStyle='#e1e9ea';g.fillRect(-5,-1.5,24.1,3);
  for(let i=-20;i<=76;i++){
    g.fillStyle=i%4?'#d3dee0':'#c0cfd3';
    g.fillRect(i/4,-1.5,.006,3);
    if(i>=-6&&i<=6)g.fillRect(-5,i/4,24.1,.006);
    if(i%4===0){
      g.fillStyle='#607b85';g.font='bold .1px sans-serif';g.textAlign='center';
      g.fillText(i/4+' m',i/4,1.25);
      g.fillRect(i/4,-.029,.012,.058);
    }else{g.fillStyle='#82949f';g.fillRect(i/4-.04,-.005,.08,.01)}
  }
  const t=new T.CanvasTexture(c);t.anisotropy=4;t.colorSpace=T.SRGBColorSpace;
  const plane=add(scene,new T.Mesh(new T.PlaneGeometry(c.width/170,c.height/170),new T.MeshBasicMaterial({map:t})));
  plane.position.set(-5+c.width/340,3-c.height/340,-.001);
  add(scene,new T.Mesh(new T.PlaneGeometry(90,90),new T.MeshBasicMaterial({color:0xcfd9de}))).position.z=-.003;
}
function box(parent,w,d,h,x,y,z,color,alpha=1){
  const mesh=add(parent,new T.Mesh(new T.BoxGeometry(w,d,h),new T.MeshStandardMaterial({
    color,roughness:.57,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1})));
  mesh.position.set(x,y,z);return mesh;
}
function clean(scene){
  const all=new Set();
  scene.traverse(o=>{if(o.geometry)all.add(o.geometry);if(o.material){all.add(o.material);if(o.material.map)all.add(o.material.map)}});
  for(const item of all)item.dispose();
}
function course(scene,boxes){
  for(const [x,y,w,d,h] of boxes){
    const wall=w>10;
    const block=box(scene,w,d,h,x,y,h/2,wall?0x50849a:0xe87b48,wall?.12:1);
    add(block,new T.LineSegments(new T.EdgesGeometry(block.geometry),
      new T.LineBasicMaterial({color:wall?0x7498a3:0x954022,opacity:wall?.54:.76,transparent:true})));
    if(!wall){
      box(scene,w+.002,d+.002,h*.052,x,y,h*.81,0xffdfad);
      box(scene,w+.015,d+.015,.004,x,y,.002,0x566d70);
    }
  }
}
function scanOverlay(scene){
  const group=add(scene,new T.Group());
  function shape(object,capacity){
    const attr=new T.BufferAttribute(new Float32Array(3*capacity),3);
    object.geometry.setAttribute('position',attr);object.frustumCulled=false;
    add(group,object);
    return (n,point)=>{
      object.geometry.setDrawRange(0,n);
      for(let i=0;i<n;i++)attr.setXYZ(i,...point(i));
      attr.needsUpdate=true;
    };
  }
  const pts=shape(new T.Points(new T.BufferGeometry(),new T.PointsMaterial({color:0x0871f0,size:.038,depthTest:false})),107);
  const beams=shape(new T.LineSegments(new T.BufferGeometry(),
    new T.LineBasicMaterial({color:0x007bbe,opacity:.19,transparent:true,depthWrite:false})),214);
  const fan=shape(new T.LineSegments(new T.BufferGeometry(),
    new T.LineBasicMaterial({color:0x148670,opacity:.47,transparent:true,depthWrite:false})),70);
  const chosen=add(scene,new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),.74,0xf24a15,.13,.105));
  let last,n;
  return ({scan,upto,candidate,heading,body},show)=>{
    group.visible=!!scan&&show;
    chosen.visible=heading!=null||!!candidate;
    if(chosen.visible){
      const a=candidate?scan.yaw+candidate[0]*Math.PI/180:heading;
      chosen.position.set(body[3],body[4],body[5]+.11);
      chosen.setDirection(new T.Vector3(Math.cos(a),Math.sin(a),0));
      chosen.setLength(candidate?Math.max(.15,candidate[1]):.86,.12,.12);
    }
    if(!group.visible)return;
    group.position.set(scan.x,scan.y,.16);group.rotation.z=scan.yaw;
    if(last!==scan){
      const pos=i=>[scan.pts[2*i],scan.pts[2*i+1],0];
      pts(scan.pts.length/2,pos);
      beams(scan.pts.length,i=>i%2?pos(i>>1):[.3,0,.105]);
    }
    if(last!==scan||n!==upto){
      n=upto;
      fan(2*n,i=>{
        if(!(i%2))return [0,0,-.15];
        const [deg,r]=scan.options[i>>1],a=deg*Math.PI/180;
        return [r*Math.cos(a),r*Math.sin(a),-.15];
      });
    }
    last=scan;
  };
}
export async function prepare(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return ()=>plan(canvas,signal);
  const shapes=await go2Parts(signal);signal.throwIfAborted();
  return ({visual,bodies})=>{
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    const scene=new T.Scene();scene.background=new T.Color(0xcfd9de);
    add(scene,new T.HemisphereLight(0xe9f8ff,0xf5ddb9,1.7)).position.z=6;
    add(scene,new T.DirectionalLight(0xfff4e7,2.35)).position.set(4,-3,5);
    add(scene,new T.DirectionalLight(0xbad7ff,1)).position.set(-1,4,2);
    floor(scene);
    const wall=add(scene,new T.Group()),overlay=scanOverlay(scene);
    const xml=visual.replace(/<geom size="0.07 0.04 0.01"[^>]*class="visual"\/>/,'');
    const robot=go2Model(scene,{xml,bodies},shapes);
    box(robot[1],.14,.08,.02,-.02,0,.06,0x95a5b6);
    const shadows=[1,5,9,13,17].map((k,i)=>{
      const s=add(scene,new T.Mesh(new T.CircleGeometry(1,30),new T.MeshBasicMaterial({
        color:0x29425a,transparent:true,opacity:i?.37:.16,depthWrite:false})));
      s.scale.set(i?.052:.30,i?.046:.133,1);return s;
    });
    const camera=new T.PerspectiveCamera(39,1,.015,80);camera.up.set(0,0,1);
    const orbit=new OrbitControls(camera,canvas);
    orbit.enablePan=false;orbit.minDistance=.8;orbit.maxDistance=21;orbit.maxPolarAngle=1.5;
    let s,boxes,mode='follow',show=true,user=false,busy=false;
    const draw=()=>{if(!busy&&s)renderer.render(scene,camera)};
    orbit.addEventListener('start',()=>user=true);orbit.addEventListener('change',draw);
    const center=new T.Vector3(),delta=new T.Vector3();
    function render(state){
      if(!state)return;
      s=state;
      if(boxes!==s.boxes){clean(wall);wall.clear();boxes=s.boxes;course(wall,boxes)}
      const {body}=s;
      for(let i=1;i<robot.length;i++){
        const k=3*robot.length+4*i;
        robot[i].position.fromArray(body,i*3);
        robot[i].quaternion.set(body[k+1],body[k+2],body[k+3],body[k]).normalize();
      }
      for(let i=0;i<5;i++){
        const b=robot[1+4*i].position;shadows[i].position.set(b.x,b.y,.001+i*.0005);
        shadows[i].rotation.z=s.yaw;
      }
      overlay(s,show);
      const fit=Math.max(1,1.7/camera.aspect);
      if(user)delta.subVectors(camera.position,orbit.target);
      center.set(body[3]+.6,body[4]*.85,.13);
      if(mode==='wide'){
        center.set(4.75,0,.03);
        if(!user)delta.set(0,-.3,8.8).multiplyScalar(fit);
      }else if(mode==='top'){
        if(!user)delta.set(0,-.03,3.6).multiplyScalar(fit);
      }else if(!user)delta.set(-1.48,-1.85,1.52).multiplyScalar(fit);
      busy=true;
      orbit.target.copy(center);camera.position.copy(center).add(delta);orbit.update();
      busy=false;draw();
    }
    const resize=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render(s);
    };
    const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
    signal.addEventListener('abort',()=>{
      s=null;ro.disconnect();orbit.dispose();clean(scene);renderer.dispose();renderer.forceContextLoss();
    },{once:true});
    return {render,camera(name){mode=name;user=false;render(s)},scan(v){show=v;render(s)}};
  };
}

// Orthographic projection for machines without WebGL 2.
function plan(canvas,signal){
  const g=canvas.getContext('2d');
  let s,wide=false,show=true;
  function render(state){
    if(!state)return;
    s=state;const p=s.body,w=canvas.clientWidth,h=canvas.clientHeight;
    canvas.width=w*2;canvas.height=h*2;
    const k=Math.min(w/(wide?12:4),h/3.1);
    g.setTransform(2,0,0,2,0,0);g.fillStyle='#dce5e6';g.fillRect(0,0,w,h);
    g.translate(w/2,h/2);g.scale(k,-k);g.translate(wide?-4.75:-p[3]-.75,0);
    for(const [x,y,b,d] of s.boxes){
      g.fillStyle=b>10?'#8199a6':'#e87842';g.fillRect(x-b/2,y-d/2,b,d);
    }
    if(show&&s.scan){
      const a=s.scan;g.save();g.translate(a.x,a.y);g.rotate(a.yaw);g.fillStyle='#1675c8';
      for(let i=0;i<a.pts.length;i+=2)g.fillRect(a.pts[i]-.02,a.pts[i+1]-.02,.04,.04);
      g.restore();
    }
    for(let n=2;n<18;n+=4){
      g.beginPath();g.moveTo(p[3*n],p[3*n+1]);
      for(let j=n+1;j<=n+3;j++)g.lineTo(p[3*j],p[3*j+1]);
      g.strokeStyle='#18313e';g.lineWidth=.056;g.stroke();
    }
    g.translate(p[3],p[4]);g.rotate(s.yaw);g.fillStyle='#304751';g.fillRect(-.22,-.09,.44,.18);
    g.fillStyle='#f15226';g.fillRect(.17,-.09,.10,.18);
  }
  const ro=new ResizeObserver(()=>render(s));ro.observe(canvas);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {render,flat:true,camera(name){wide=name==='wide';render(s)},scan(v){show=v;render(s)}};
}
