import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {go2Parts,go2Model} from '../go2/scene.js?v=rise1';
import {load} from './assets.js';

const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const foot=[5,9,13,17];
const floorAt=(x,h)=>x<.42?0:h;
const solid=(color,more={})=>new T.MeshBasicMaterial({color,...more});
function mesh(parent,geo,mat){
  const obj=new T.Mesh(geo,mat);parent.add(obj);return obj;
}

// MuJoCo reports qpos after mj_step. Compose the link frames here rather
// than using stale, pre-step world transforms or calling mj_forward again.
export function kinematics(model,groups){
  const axes=model.jnt_axis.map(a=>vector().fromArray(a));
  for(let i=2;i<groups.length;i++){
    const b=groups[i];
    groups[model.body_parentid[i]].add(b);
    b.position.fromArray(model.body_pos[i]);
  }
  return q=>{
    const base=groups[1];
    base.position.fromArray(q);
    base.quaternion.set(q[4],q[5],q[6],q[3]).normalize();
    for(let i=2;i<groups.length;i++){
      const j=model.body_jntadr[i];
      if(j>0)groups[i].quaternion.setFromAxisAngle(axes[j],q[model.jnt_qposadr[j]]);
    }
    base.updateMatrixWorld(true);
  };
}
function board(scene){
  // Draw both surfaces at one physical scale. The lip covers the actual
  // change in support height, 420 mm ahead of the initial body centre.
  const w=4,h=2.8,scale=480,start=-1.28;
  function paint(upper){
    const canvas=document.createElement('canvas');
    canvas.width=w*scale;canvas.height=h*scale;
    const g=canvas.getContext('2d');
    g.translate(-start*scale,canvas.height/2);g.scale(scale,-scale);
    const line=(x,y,u,v,color,width)=>{
      g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=color;g.lineWidth=width;g.stroke();
    };
    g.fillStyle='#b9c9cf';g.fillRect(start,-h/2,w,h);
    g.fillStyle=upper?'#ebeeea':'#dce5e4';g.fillRect(start,-.4,w,.8);
    for(let i=-6;i<12;i++){
      let col=i%2?'#adbec342':'#8ea1a746';
      line(i*.25,-h/2,i*.25,h/2,col,.002);
      line(start,i*.25,start+w,i*.25,col,.002);
    }
    g.fillStyle='#37aa961f';g.fillRect(.65,-.4,1.85,.8);
    for(const sign of [1,-1]){
      line(start,.4*sign,start+w,.4*sign,'#fff',.016);
      for(let i=-12;i<27;i++)line(i*.1,.422*sign,i*.1,(i%5?.442:.469)*sign,'#829399',.004);
    }
    g.setLineDash([.04,.04]);line(-.3,0,2.1,0,'#809fa4',.006);g.setLineDash([]);
    line(0,-.4,0,.4,'#537382',.009);
    line(.65,-.42,.65,.42,'#008375',.014);
    for(const s of [-1,1]){
      function label(txt,x,y,color,size){
        g.save();g.translate(x,y);g.scale(.001,-.001);g.font='700 '+size+'px system-ui,sans-serif';
        g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(txt,0,0);g.restore();
      }
      label('0',0,.527*s,'#385769',78);
      label('650 mm',.65,.527*s,'#006d62',69);
      label('1 m',1.12,.527*s,'#385769',69);
      if(upper){
        g.fillStyle='#d0904c';g.fillRect(.42,-1.4,.016,2.8);
        for(let i=0;i<12;i++)line(.44,s*(.46+i*.08),.47,s*(.49+i*.08),'#ca823a',.019);
      }
    }
    for(let i=0;i<4;i++){
      const x=.81+i*.08;
      line(x-.025,-.035,x,0,'#499e9070',.008);
      line(x-.025,.035,x,0,'#499e9070',.008);
    }
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const plane=new T.PlaneGeometry(w,h);
    const m=mesh(scene,plane,solid(0xffffff,{map:tex}));m.position.set(start+w/2,0,0);
    if(upper){
      for(let i=0;i<plane.attributes.position.count;i++)if(plane.attributes.position.getX(i)<0){
        plane.attributes.position.setX(i,.42-(start+w/2));plane.attributes.uv.setX(i,(.42-start)/w);
      }
    }
    return m;
  }
  const lower=paint(false),upper=paint(true);
  const ground=mesh(scene,new T.PlaneGeometry(24,24),solid(0xb9c9cf));ground.position.z=-.001;
  const edge=mesh(scene,new T.BoxGeometry(4,6,1),solid(0xb17537));
  const top=mesh(scene,new T.PlaneGeometry(4,6),solid(0xb9c9cf));
  return h=>{
    upper.visible=edge.visible=top.visible=h>0;
    if(h>0){
      upper.position.z=h;top.position.set(2.42,0,h-.00025);
      edge.scale.z=h-.0005;edge.position.set(2.42,0,(h-.0005)/2);
    }
    lower.position.z=0;
  };
}
function effects(scene,groups){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,'#132e39dd');g.addColorStop(.5,'#192f384a');g.addColorStop(1,'#23373f00');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const shadow=()=>mesh(scene,new T.PlaneGeometry(),solid(0xffffff,{map:texture,transparent:true,depthWrite:false}));
  const pads=foot.map(shadow);
  const blot=[shadow(),shadow()];
  // Clip each half to the support plane so the shadow never bridges a step.
  for(const [i,p] of blot.entries()){
    p.material.clippingPlanes=[new T.Plane(vector(i?1:-1,0,0),i?-.42:.42)];
    p.scale.set(.9,.58,1);p.material.opacity=.62;
  }
  const focus=mesh(scene,new T.RingGeometry(.029,.039,32),solid(0xf06b35));
  const shaft=mesh(scene,new T.CylinderGeometry(.013,.013,1,16),solid(0xf05924));
  const tip=mesh(scene,new T.ConeGeometry(.046,.098,24),solid(0xf05924));
  const form=mesh(scene,new T.RingGeometry(.04,.055,28),solid(0xff9360,{side:T.DoubleSide}));
  form.rotation.x=Math.PI/2;
  const point=vector();
  return s=>{
    const {q,h,force,leg}=s;
    const yaw=Math.atan2(2*(q[3]*q[6]+q[4]*q[5]),1-2*(q[5]**2+q[6]**2));
    for(const [i,p] of blot.entries()){
      p.position.set(q[0],q[1],(i?h:0)+.00065);p.rotation.z=yaw;
    }
    focus.visible=leg!=null;
    for(let i=0;i<4;i++){
      point.setFromMatrixPosition(groups[foot[i]].matrixWorld);
      const z=floorAt(point.x,h),up=Math.max(0,point.z-.022-z);
      pads[i].position.set(point.x,point.y,z+.001);
      pads[i].scale.set(.124+up,.108+up,1);pads[i].material.opacity=Math.max(.12,1-up*8);
      if(leg===i)focus.position.set(point.x,point.y,z+.002);
    }
    shaft.visible=tip.visible=form.visible=!!force;
    if(force){
      const dir=Math.sign(force),length=.12+Math.min(.26,.002*Math.abs(force));
      const x=q[0],y=q[1]-.148*dir,z=q[2];
      tip.position.set(x,y,z);tip.rotation.z=dir===1?0:Math.PI;
      shaft.position.set(x,y-dir*(.049+length/2),z);shaft.scale.y=length;
      form.position.set(x,y-dir*(.049+length),z);
    }
  };
}
function dispose(scene){
  const resources=new Set();
  scene.traverse(n=>{
    if(n.geometry)resources.add(n.geometry);
    if(n.material){resources.add(n.material);if(n.material.map)resources.add(n.material.map)}
  });
  for(const r of resources)r.dispose();
}
function three(canvas,gl,model,parts,xml,signal){
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
  renderer.localClippingEnabled=true;
  renderer.setPixelRatio(Math.min(1.7,devicePixelRatio));
  canvas.dataset.engine='webgl2';
  const scene=new T.Scene();scene.background=new T.Color(0xb9c9cf);
  const ambient=new T.HemisphereLight(0xe6f5ff,0xe7dac7,1.76);ambient.position.z=4;scene.add(ambient);
  const key=new T.DirectionalLight(0xfff3df,2.5);key.position.set(3,-4,6);scene.add(key);
  const fill=new T.DirectionalLight(0xb3d7f9,1.45);fill.position.set(-1,4,3);scene.add(fill);
  const groups=go2Model(scene,{bodies:model.bodies,xml},parts);
  const pose=kinematics(model,groups);
  const ground=board(scene),effectsAt=effects(scene,groups);
  const camera=new T.PerspectiveCamera(34,1,.02,50);camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.57;orbit.maxDistance=4;orbit.maxPolarAngle=Math.PI*.486;orbit.enablePan=false;
  let user=false,busy=false,last,mode='follow';
  const ray=vector(),center=vector();
  orbit.addEventListener('start',()=>{user=true});
  orbit.addEventListener('change',()=>{if(last&&!busy)renderer.render(scene,camera)});
  function draw(state,reset=false){
    if(!state||signal.aborted)return;
    if(!reset&&state.q===last?.q&&state.force===last.force&&state.leg===last.leg&&state.h===last.h)return;
    last=state;
    pose(state.q);ground(state.h);effectsAt(state);
    const [x,y]=state.q;
    const zoom=Math.max(1,1.28/camera.aspect);
    if(user)ray.copy(camera.position).sub(orbit.target);
    else if(mode==='above')ray.set(0,-.015,1.94).multiplyScalar(zoom);
    else if(mode==='side')ray.set(.02,-1.40,.39).multiplyScalar(zoom);
    else ray.set(.79,-1.43,.76).multiplyScalar(zoom);
    center.set(x+.058,y*.83,.202+floorAt(x,state.h));
    busy=true;
    orbit.target.copy(center);camera.position.copy(center).add(ray);orbit.update();
    renderer.render(scene,camera);busy=false;
  }
  const fit=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    draw(last,true);
  };
  const observer=new ResizeObserver(fit);observer.observe(canvas);fit();
  signal.addEventListener('abort',()=>{observer.disconnect();orbit.dispose();dispose(scene);renderer.dispose()},{once:true});
  return {draw,view(v){mode=v;user=false;draw(last,true)}};
}

function fallback(canvas,model,signal){
  canvas.dataset.engine='2d';
  const ctx=canvas.getContext('2d');
  const groups=model.bodies.map(()=>new T.Group());
  const pose=kinematics(model,groups);
  let last,mode='side';
  function draw(s){
    if(!s)return;
    last=s;pose(s.q);
    const p=groups.map(g=>vector().setFromMatrixPosition(g.matrixWorld));
    const w=canvas.width,h=canvas.height,above=mode==='above',m=Math.min(w/1.32,h/.88);
    const x=v=>w*.46+(v-s.q[0])*m;
    const y=(v,z)=>above?h*.5-(v-s.q[1])*m:h*.74-z*m;
    const sy=above?0:y(0,0);
    ctx.fillStyle='#d7e3e5';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#a8bac3';ctx.fillRect(0,sy,w,h-sy);
    if(s.h){
      ctx.fillStyle=above?'#bfced3':'#b17537';ctx.fillRect(x(.42),above?0:y(0,s.h),w,h);
      ctx.fillStyle='#d0904c';ctx.fillRect(x(.42),above?0:y(0,s.h),m*.01,h);
    }
    ctx.fillStyle='#007865';ctx.fillRect(x(.65),above?0:y(0,s.h)-m*.025,.016*m,h);
    ctx.lineCap='round';ctx.lineJoin='round';
    function segment(a,b,c,size){
      ctx.lineWidth=size*m;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x(a.x),y(a.y,a.z));ctx.lineTo(x(b.x),y(b.y,b.z));ctx.stroke();
    }
    for(const k of [0,2,1,3]){
      let j=foot[k],c=k%2?'#29414c':'#7e9097';
      segment(p[j-3],p[j-2],c,.063);segment(p[j-2],p[j-1],c,.044);
      segment(p[j-1],p[j],c,.025);segment(p[j],p[j],'#1b282d',.044);
    }
    const a=p[2].clone().lerp(p[6],.5),b=p[10].clone().lerp(p[14],.5);
    segment(b,a,'#354c59',.134);segment(a,a.clone().lerp(b,-.13),'#899ca7',.114);
  }
  const observer=new ResizeObserver(()=>{
    canvas.width=2*canvas.clientWidth;canvas.height=2*canvas.clientHeight;draw(last);
  });
  observer.observe(canvas);signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return {draw,view(v){mode=v;draw(last)}};
}

export async function prepare(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return model=>fallback(canvas,model,signal);
  const [parts,xml]=await Promise.all([go2Parts(signal),load('unitree.xml',signal)]);
  return model=>three(canvas,gl,model,parts,xml,signal);
}
