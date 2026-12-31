import * as T from '../../vendor/three.module.min.js';
import {OrbitControls} from '../../vendor/OrbitControls.js';
import {go2Parts,go2Model} from '../scene.js?v=rise1';

const point=(...p)=>new T.Vector3(...p);
const flat=color=>new T.MeshBasicMaterial({color});
const solid=(color,metalness=.08,roughness=.62)=>new T.MeshStandardMaterial({color,metalness,roughness});
const legs=['FL','FR','RL','RR'];
function mesh(g,geometry,mat,x=0,y=0,z=0){
  const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);g.add(m);return m;
}
function block(g,mat,x,y,z,w,d,h){
  return mesh(g,new T.BoxGeometry(w,d,h),mat,x,y,z);
}
function free(scene,exclude=new Set()){
  const seen=new Set();
  scene.traverse(n=>{
    for(const item of [n.geometry,n.material,n.material?.map]){
      if(item&&!seen.has(item)&&!exclude.has(item)){seen.add(item);item.dispose()}
    }
  });
}

function lane(scene,cfg){
  const side=solid(0x23343b),top=[solid(0x53676e),solid(0x4e626a)];
  const stripe=flat(0xe8eeeb),edge=flat(0xb7c6c7),green=flat(0x66efb7),red=flat(0xff7243);
  const plate=(x,w,h,i)=>{
    block(scene,side,x,0,h-.11,w,1.48,.22);
    const cap=block(scene,top[i%2],x,0,h-.013,w-.002,1.478,.026);
    cap.receiveShadow=true;cap.position.z+=.0005;
    for(const s of [1,-1]){
      block(scene,edge,x,s*.70,h+.001,w-.005,.012,.001);
      if(i%4===0)block(scene,stripe,x,s*.663,h+.001,.023,.06,.001);
    }
    if(x<cfg.finish)block(scene,stripe,x,0,h+.001,Math.min(w*.52,.24),.014,.001);
  };
  plate(-1,2,0,0);
  cfg.heights.forEach((h,i)=>plate((i+.5)*cfg.width,cfg.width,h,i));
  plate(cfg.width*cfg.heights.length+1,2,0,0);
  block(scene,green,cfg.finish,0,.003,.075,.6,.002);
  for(const s of [-1,1]){
    block(scene,red,cfg.finish,s*.516,.003,.075,.432,.002);
    block(scene,green,cfg.finish+.15,s*.298,.003,.38,.012,.002);
    for(let i=0;i<4;i++)block(scene,stripe,cfg.finish-.09,s*(.036+i*.076),.003,.034,.037,.001);
  }
  const post=solid(0x254552,.38),rail=solid(0x658794,.35),brass=solid(0xffb54a,.18,.48);
  const meters=[];
  // The frame marks pivots only. It adds no colliders to the scored scene.
  cfg.stations.forEach((x,i)=>{
    const h=cfg.length+.295;
    block(scene,post,x,.875,(h-.24)/2,.047,.065,h+.34);
    block(scene,rail,x,.073,h+.042,.042,1.64,.034);
    block(scene,post,x,.875,-.205,.21,.25,.075);
    block(scene,brass,x,.875,.23,.05,.07,.083);
    const meter=flat(0xe0eceb);
    meters.push(meter);
    for(let j=0;j<=i;j++)block(scene,meter,x,.847-(j+1)*.06,h+.042,.046,.028,.04);
  });
  const ground=block(scene,solid(0xacc1c7),3,0,-.259,80,80,.014);ground.receiveShadow=true;
  const grid=new T.GridHelper(32,64,0x7999a5,0x9fb7be);
  grid.rotation.x=Math.PI/2;grid.position.set(3,0,-.25);scene.add(grid);
  return meters;
}
function hardware(scene,cfg,groups){
  const steel=solid(0x2d4651,.35),cap=solid(0x64818b,.46);
  const markers=lane(scene,cfg);
  const bobs=cfg.stations.map((_,i)=>{
    const g=groups[cfg.bodies.indexOf('hammer'+i)];
    const ball=mesh(g,new T.SphereGeometry(cfg.radius,48,28),solid(0xff521d,.19,.33),0,0,-cfg.length);
    ball.castShadow=true;
    for(const side of [-1,1]){
      const tape=mesh(ball,new T.TorusGeometry(cfg.radius*.959,.007,8,52),flat(0xffdfaa),0,0,side*.051);
      tape.rotation.z=.05;
    }
    const rod=mesh(g,new T.CylinderGeometry(.009,.009,cfg.length,12),steel,0,0,-cfg.length/2);
    rod.rotation.x=Math.PI/2;rod.castShadow=true;
    const pin=mesh(g,new T.CylinderGeometry(.055,.055,.082,24),cap);
    pin.rotation.z=Math.PI/2;
    return ball.material;
  });
  return s=>{
    for(let i=0;i<3;i++){
      markers[i].color.set(s.impulse[i]>=.5?0x43f4a9:s.release[i]>=0?0xff702b:0xe0eceb);
      bobs[i].emissive.set(s.contacts[i]>0?0xff712d:0x000000);
    }
  };
}
function signals(scene,cfg,groups){
  const glow=flat(0x7bffdc);
  const ring=mesh(scene,new T.TorusGeometry(.059,.006,9,40),glow);
  const joint=mesh(scene,new T.SphereGeometry(.035,24,12),flat(0xffb852));
  const spots=legs.map(leg=>groups[cfg.bodies.indexOf(leg+'_calf')]);
  const toe=point();
  return (i,k)=>{
    ring.visible=i>=0;
    joint.visible=i>=0&&k>=0;
    if(i>=0){
      const b=spots[i];
      toe.set(-.002,0,-.213).applyQuaternion(b.quaternion).add(b.position);
      ring.position.copy(toe);ring.position.z+=.006;
      if(k>=0)joint.position.copy(groups[cfg.bodies.indexOf(legs[i]+'_'+['hip','thigh','calf'][k])].position);
    }
  };
}

export async function createScene(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return projected(canvas,signal);
  const [shapes,xml]=await Promise.all([go2Parts(signal),fetch(new URL('../go2.xml',import.meta.url),{signal}).then(r=>{
    if(!r.ok)throw Error('Go2 mesh placement '+r.status);return r.text();
  })]);
  signal.throwIfAborted();
  const renderer=new T.WebGLRenderer({canvas,context:gl});
  canvas.dataset.engine='webgl2';
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.02,70);
  scene.background=new T.Color(0xd6e2e3);scene.fog=new T.FogExp2(0xd6e2e3,.053);
  const sky=new T.HemisphereLight(0xeaf7ff,0xffe1bd,1.9);
  sky.position.z=5;scene.add(sky);
  const sun=new T.DirectionalLight(0xfff4df,2.7);
  sun.position.set(5.1,-4.2,7);sun.target.position.set(3,0,.2);scene.add(sun,sun.target);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-5.6,right:5.6,top:3,bottom:-3,near:.5,far:16});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536,768);sun.shadow.bias=-.0002;sun.shadow.normalBias=.004;
  const fill=new T.DirectionalLight(0xc9eaff,1.35);fill.position.set(-3,4,2);scene.add(fill);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minDistance=.65;orbit.maxDistance=18;
  orbit.maxPolarAngle=Math.PI*.49;
  let parts,groups,update,highlight,mode='follow',custom=false,last,busy=false;
  const offset=point(),look=point();
  const render=()=>{if(!busy&&last)renderer.render(scene,camera)};
  orbit.addEventListener('start',()=>{custom=true});
  orbit.addEventListener('change',render);
  const shared=new Set(Object.values(shapes));
  function setup(cfg){
    last=null;
    if(parts){scene.remove(parts);free(parts,shared)}
    parts=new T.Group();scene.add(parts);
    groups=go2Model(parts,{xml,bodies:cfg.bodies},shapes);
    parts.traverse(x=>{if(x.isMesh){x.castShadow=true;x.receiveShadow=true}});
    update=hardware(parts,cfg,groups);
    highlight=signals(parts,cfg,groups);
  }
  function draw(s,leg=-1,j=-1){
    if(!groups||!s)return;
    last=[s,leg,j];
    for(let i=1;i<groups.length;i++){
      const b=groups[i],off=3*groups.length+i*4;
      b.position.fromArray(s.pose,3*i);
      b.quaternion.set(s.pose[off+1],s.pose[off+2],s.pose[off+3],s.pose[off]).normalize();
    }
    update(s);highlight(leg,j);
    const x=s.q[0],y=s.q[1],factor=Math.max(1,1.32/camera.aspect);
    if(custom)offset.copy(camera.position).sub(orbit.target);
    if(mode==='lane'){
      look.set(3.17,0,.49);
      if(!custom)offset.set(-1.10,-6.4,3.22).multiplyScalar(1.82/camera.aspect);
    }else if(mode==='above'){
      look.set(x+.30,0,.32);
      if(!custom)offset.set(-.005,-.24,3.58).multiplyScalar(factor);
    }else{
      look.set(x+.29,y*.69,.415);
      if(!custom)offset.set(-2.04,-1.26,1.44).multiplyScalar(factor);
    }
    busy=true;
    camera.position.addVectors(look,offset);orbit.target.copy(look);
    orbit.update();busy=false;render();
  }
  const resize=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(last)draw(...last);
  });
  resize.observe(canvas);
  signal.addEventListener('abort',()=>{
    resize.disconnect();orbit.dispose();sun.shadow.dispose();free(scene);renderer.dispose();
  },{once:true});
  return {setup,draw,camera(v){mode=v;custom=false;if(last)draw(...last)}};
}

// Orthographic view of the very same transforms for browsers without WebGL.
function projected(canvas,signal){
  const ctx=canvas.getContext('2d');
  canvas.dataset.engine='kinematics';
  let cfg,mode='follow',last;
  function draw(s,leg=-1){
    if(!cfg||!s)return;
    last=[s,leg];
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(devicePixelRatio,2);canvas.width=w*scale;canvas.height=h*scale;ctx.scale(scale,scale);
    ctx.fillStyle='#d6e2e3';ctx.fillRect(0,0,w,h);
    const f=mode==='lane'?w/8.5:Math.min(h/1.93,w/2.9),mid=mode==='lane'?3.2:s.q[0]+.28;
    const map=([x,y,z])=>[w/2+(x-mid-.25*y)*f,h*.74-f*(z+.32*y)];
    const path=(points,color,size,fill=false)=>{
      ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...map(p)));
      if(fill){ctx.fillStyle=color;ctx.fill()}
      else{ctx.lineWidth=size;ctx.strokeStyle=color;ctx.lineCap='round';ctx.stroke()}
    };
    const dot=(p,r,c)=>{ctx.beginPath();ctx.arc(...map(p),r*f,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()};
    for(let i=-6;i<30;i++){
      const x=i*.27,z=cfg.heights[i]||0;
      path([[x,-.74,z],[x,.74,z],[x+.268,.74,z],[x+.268,-.74,z]],i%2?'#50646b':'#5a6e75',0,true);
    }
    path([[6.4,-.3,.002],[6.4,.3,.002]],'#62f0ba',4);
    const xyz=(name,v=null)=>{
      const n=cfg.bodies.indexOf(name),j=3*cfg.bodies.length+4*n;
      const p=point().fromArray(s.pose,3*n);
      if(v)p.add(v.applyQuaternion(new T.Quaternion(s.pose[j+1],s.pose[j+2],s.pose[j+3],s.pose[j])));
      return p.toArray();
    };
    for(const i of [0,2,1,3]){
      const at=part=>xyz(legs[i]+'_'+part);
      const foot=xyz(legs[i]+'_calf',point(-.002,0,-.213));
      path([at('hip'),at('thigh'),at('calf'),foot],leg===i?'#63ffcf':'#192b37',.032*f);
      dot(at('thigh'),.045,'#8f9aa4');dot(foot,.03,'#172632');
    }
    path([xyz('base',point(-.205,0,0)),xyz('base',point(.224,0,0))],'#142431',.16*f);
    path([xyz('base',point(-.205,0,.028)),xyz('base',point(.202,0,.028))],'#eaf0f5',.08*f);
    cfg.stations.forEach((_,i)=>{
      const a=xyz('hammer'+i),b=xyz('hammer'+i,point(0,0,-cfg.length));
      path([a,b],'#253b43',.018*f);dot(b,cfg.radius,s.contacts[i]?'#ffac33':'#ff5428');
    });
  }
  const resize=new ResizeObserver(()=>{if(last)draw(...last)});resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {setup(c){cfg=c;last=null},draw,camera(v){mode=v;if(last)draw(...last)}};
}
