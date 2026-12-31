import * as T from '../../vendor/three.module.min.js';
import {OrbitControls} from '../../vendor/OrbitControls.js';
import {go2Parts,go2Model} from '../scene.js?v=rise1';
import {faultTests} from './state.js';

const local=(x,y,z)=>new T.Vector3(x,y,z);
const zAxis=local(0,0,1),legs=['FL','FR','RL','RR'];
const flat=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});
function mesh(scene,geometry,material){
  const object=new T.Mesh(geometry,material);scene.add(object);return object;
}
function clear(scene){
  const items=new Set();
  scene.traverse(n=>{
    if(n.geometry)items.add(n.geometry);
    if(n.material){items.add(n.material);if(n.material.map)items.add(n.material.map)}
  });
  for(const x of items)x.dispose();
}
function terrain(scene){
  // Heights are the post-draw values in the MuJoCo model. Unitree's tests
  // use an actual plane. Slope in the randomized exam is a gravity vector.
  const material=new T.MeshStandardMaterial({color:0xd2dde0,roughness:1,metalness:0});
  const g=mesh(scene,new T.PlaneGeometry(16,16,160,160),material);
  const mat=flat(0xb4c5cb);mesh(scene,new T.PlaneGeometry(80,80),mat).position.z=-.006;
  let previous;
  return model=>{
    if(previous===model)return;
    previous=model;
    const a=g.geometry.attributes.position,flat=!model.field;
    if(!flat&&String(model.shape)!=='161,161,8,8')throw Error('Unexpected height map');
    for(let r=0;r<161;r++)for(let c=0;c<161;c++)
      a.setZ(r*161+c,flat?0:model.scale*model.field[(160-r)*161+c]);
    a.needsUpdate=true;g.geometry.computeVertexNormals();
  };
}

function course(scene){
  const lane=new T.Group(),scored=new T.Group();
  lane.add(scored);scene.add(lane);
  const strip=(p,w,h,x,y,z,color,opacity=1)=>{
    const m=mesh(p,new T.PlaneGeometry(w,h),flat(color,{transparent:opacity!==1,opacity,depthWrite:false}));
    m.position.set(x,y,z);return m;
  };
  // The corridor and target band are scoring annotations in the yaw frame
  // used by judge(), which starts at i0. They never enter the contact model.
  strip(scored,2,2,5,0,.0003,0x6fceb5,.22);
  for(const y of [-1,1])strip(scored,6,.013,3,y,.0007,0x478594,.6);
  for(const x of [0,4,6])strip(scored,.015,2,x,0,.0011,x?0x268c7a:0x73899c,.75);
  for(let i=-6;i<36;i++){
    strip(lane,.093,.008,.2*i,0,.0009,0x78929d,.76);
    for(const y of [-.49,.49])strip(lane,.006,i%5?.067:.16,.2*i,y,.0011,0x839ba3,.72);
  }
  for(let x=0;x<=6;x++){
    const paper=document.createElement('canvas');paper.width=256;paper.height=96;
    const brush=paper.getContext('2d');
    brush.fillStyle=x===4||x===6?'#126a5b':'#435b70';
    brush.font='600 66px system-ui,sans-serif';brush.textAlign='center';brush.textBaseline='middle';
    brush.fillText(x+' m',128,46);
    const map=new T.CanvasTexture(paper);map.colorSpace=T.SRGBColorSpace;
    const label=mesh(scored,new T.PlaneGeometry(.39,.146),flat(0xffffff,{map,transparent:true,depthWrite:false}));
    label.position.set(x,-.68,.0017);
  }
  const ring=mesh(scene,new T.RingGeometry(.046,.052,52),flat(0xb04e18));
  return (s,test,h)=>{
    const {x,y,a}=s.origin||s.base;
    lane.rotation.z=a;lane.position.set(x,y,h);
    scored.visible=!!s.origin&&!faultTests.includes(test);
    ring.visible=!!s.stop;
    if(s.stop)ring.position.set(s.stop[0],s.stop[1],h+.003);
  };
}

function mark(scene){
  const field=document.createElement('canvas');field.width=field.height=80;
  const g=field.getContext('2d'),grad=g.createRadialGradient(40,40,0,40,40,40);
  grad.addColorStop(0,'#173435ef');grad.addColorStop(.66,'#21363c67');grad.addColorStop(1,'#24445100');
  g.fillStyle=grad;g.fillRect(0,0,80,80);
  const map=new T.CanvasTexture(field);map.colorSpace=T.SRGBColorSpace;
  const patches=Array.from({length:5},()=>mesh(scene,new T.PlaneGeometry(),flat(0xffffff,{map,depthWrite:false,transparent:true})));
  const contact=Array.from({length:4},()=>mesh(scene,new T.RingGeometry(.025,.038,24),flat(0x007e68)));
  const v=local(0,0,0);
  return (s,bodies,h)=>{
    const {names}=s.model,base=bodies[1];
    patches[0].position.copy(base.position);patches[0].position.z=h+.0012;
    patches[0].rotation.z=Math.atan2(2*(s.q[3]*s.q[6]+s.q[4]*s.q[5]),1-2*(s.q[5]**2+s.q[6]**2));
    patches[0].scale.set(.92,.58,1);patches[0].material.opacity=.53;
    for(let i=0;i<legs.length;i++){
      const b=bodies[names.indexOf(legs[i]+'_calf')];
      v.set(0,0,-.213).applyQuaternion(b.quaternion).add(b.position);
      const p=patches[i+1],u=Math.max(0,v.z-.022);
      p.position.set(v.x,v.y,h+.0015);p.scale.set(.125+u,.104+u,1);
      p.material.opacity=Math.max(.16,.86-u*5);
      contact[i].visible=!!s.feet[i];contact[i].position.set(v.x,v.y,h+.0026);
    }
  };
}
function path(scene){
  const g=new T.BufferGeometry(),data=new T.BufferAttribute(new Float32Array(12500*3),3);
  g.setAttribute('position',data);g.setDrawRange(0,0);
  const line=new T.Line(g,new T.LineBasicMaterial({color:0x235d94}));
  line.frustumCulled=false;scene.add(line);
  let history,end;
  return (s,trail,h)=>{
    if(history!==trail){history=trail;end=0}
    if(end<trail.length){
      for(;end<trail.length;end++)data.setXYZ(end,trail[end][0],trail[end][1],h+.0021);
      data.needsUpdate=true;
    }
    g.setDrawRange(0,Math.min(s.motion,end));
  };
}
// A plan stop shows the four hip-relative targets before the subsequent
// attitude and load corrections. The segment begins at the actual foot.
function planning(scene){
  const target=Array.from({length:4},()=>mesh(scene,new T.SphereGeometry(.014,16,11),
    flat(0xff8c26,{depthTest:false,transparent:true,opacity:.97})));
  const lines=Array.from({length:4},()=>{
    const g=new T.BufferGeometry(),v=new T.BufferAttribute(new Float32Array(6),3);
    g.setAttribute('position',v);
    const link=new T.Line(g,new T.LineBasicMaterial({color:0xc64e0c,transparent:true,depthTest:false}));
    link.frustumCulled=false;scene.add(link);return link;
  });
  const foot=local(0,0,0);
  return (s,groups,visible)=>{
    const base=groups[1];
    for(let i=0;i<4;i++){
      const ball=target[i],line=lines[i];
      ball.visible=line.visible=visible;
      if(!visible)continue;
      const calf=groups[s.model.names.indexOf(legs[i]+'_calf')];
      foot.set(0,0,-.213).applyQuaternion(calf.quaternion).add(calf.position);
      const [x,y,z]=s.plan[0][i];
      const dest=ball.position.set(x+(i<2?.1934:-.1934),y+(i%2?-.0465:.0465),z);
      dest.applyQuaternion(base.quaternion).add(base.position);
      const a=line.geometry.attributes.position;
      a.setXYZ(0,foot.x,foot.y,foot.z);a.setXYZ(1,dest.x,dest.y,dest.z);a.needsUpdate=true;
      ball.renderOrder=4;line.renderOrder=3;
    }
  };
}
const showing=s=>!!s?.plan&&(s.op==='feet'||s.op==='inverse');
function loads(scene){
  const push=new T.ArrowHelper(local(1,0,0),local(0,0,0),.45,0xe24925,.11,.086);scene.add(push);
  const shaft=mesh(push,new T.CylinderGeometry(.009,.009,.374,12),flat(0xe24925));
  shaft.position.y=.187;
  const torque=new T.Group();scene.add(torque);
  const arc=mesh(torque,new T.TorusGeometry(.205,.009,8,44,1.4*Math.PI),flat(0xe24925));
  const head=mesh(torque,new T.ConeGeometry(.031,.077,14),flat(0xe24925));
  const end=1.4*Math.PI;
  head.position.set(.205*Math.cos(end),.205*Math.sin(end),0);head.rotation.z=end;
  const unit=local(0,0,0);
  return s=>{
    const a=s.pad;
    push.visible=!!(a[0]||a[1]||a[2]);
    torque.visible=!!(a[3]||a[4]||a[5]);
    if(push.visible){
      unit.fromArray(a).normalize();
      push.setDirection(unit);push.position.fromArray(s.q).addScaledVector(unit,-.52);
      push.position.z+=.133;
    }
    if(torque.visible){
      torque.position.fromArray(s.q);
      torque.quaternion.setFromUnitVectors(zAxis,unit.fromArray(a,3).normalize());
    }
  };
}

export async function prepare(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return ()=>projection(canvas,signal);
  const shapes=await go2Parts(signal);signal.throwIfAborted();
  return info=>{
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
    canvas.dataset.engine='webgl2';renderer.setPixelRatio(Math.min(devicePixelRatio,1.66));
    const scene=new T.Scene();scene.background=new T.Color(0xd7e3e5);
    scene.fog=new T.FogExp2(0xdbe4e6,.062);
    const ambient=new T.HemisphereLight(0xe9f8ff,0xe0d9c5,1.7);ambient.position.z=4;scene.add(ambient);
    const key=new T.DirectionalLight(0xfff5df,2.24);key.position.set(3,-4,6);scene.add(key);
    const rim=new T.DirectionalLight(0xb8dcfa,1.38);rim.position.set(-1,3,3);scene.add(rim);
    const field=terrain(scene),lane=course(scene),trace=path(scene),forces=loads(scene),shadows=mark(scene),plans=planning(scene);
    const cam=new T.PerspectiveCamera(34,1,.015,76);cam.up.set(0,0,1);
    const controls=new OrbitControls(cam,canvas);
    controls.enablePan=false;controls.minDistance=.54;controls.maxDistance=15;
    controls.maxPolarAngle=Math.PI*.486;
    const ray=local(0,0,0),center=local(0,0,0),models=new Map();
    let mode='track',last,history,manual=false,waiting=false,test;
    const draw=()=>{if(!waiting&&last)renderer.render(scene,cam)};
    controls.addEventListener('start',()=>{manual=true});controls.addEventListener('change',draw);
    function render(s,trail,t,force=false){
      if(!s)return;
      if(last?.body===s.body&&s.pad===last.pad&&s.feet===last.feet&&s.origin===last.origin&&showing(s)===showing(last)&&!force)return;
      if(last?.model!==s.model)manual=false;
      last=s;history=trail;test=t;
      const official=s.model.names[1]==='base_link';
      if(!models.has(official))models.set(official,go2Model(scene,{bodies:s.model.names,xml:official?info.unitree:info.xml},shapes));
      for(const [key,list] of models)for(const b of list)b.visible=key===official;
      const groups=models.get(official);
      for(let i=1;i<groups.length;i++){
        const b=groups[i],q=3*groups.length+i*4;
        b.position.fromArray(s.body,3*i);
        b.quaternion.set(s.body[q+1],s.body[q+2],s.body[q+3],s.body[q]).normalize();
      }
      const h=s.model.scale+.0005;
      field(s.model);lane(s,t,h);trace(s,trail,h);forces(s);shadows(s,groups,h);plans(s,groups,showing(s));
      const base=s.origin||s.base,axis=base.a;
      const p=s.q,fit=Math.max(1,1.3/cam.aspect);
      if(manual)ray.copy(cam.position).sub(controls.target);
      if(mode==='course'){
        center.set(base.x+2.85*Math.cos(axis),base.y+2.85*Math.sin(axis),.04);
        if(!manual)ray.set(.22,-2.5,2.8).multiplyScalar(Math.max(1.24,3.1/cam.aspect));
      }else{
        center.set(p[0],p[1],mode==='top'?.1:.195);
        if(!manual){
          if(mode==='top')ray.set(0,-.001,1.92).multiplyScalar(fit);
          else if(mode==='side')ray.set(0,-1.51,.135).multiplyScalar(fit);
          else ray.set(.82,-1.19,.52).multiplyScalar(fit);
        }
      }
      if(!manual)ray.applyAxisAngle(zAxis,axis);
      waiting=true;controls.target.copy(center);cam.position.copy(center).add(ray);controls.update();waiting=false;draw();
    }
    function size(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w&&h){
        renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
        if(last)render(last,history,test,true);
      }
    }
    const ro=new ResizeObserver(size);ro.observe(canvas);size();
    signal.addEventListener('abort',()=>{
      last=null;ro.disconnect();controls.dispose();clear(scene);renderer.dispose();renderer.forceContextLoss();
    },{once:true});
    return {render,camera(name){mode=name;manual=false;render(last,history,test,true)}};
  };
}

function projection(canvas,signal){
  canvas.dataset.engine='kinematics';
  const ctx=canvas.getContext('2d');let state;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight,s=state;
    if(!w||!h||!s)return;
    canvas.width=w*2;canvas.height=h*2;ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle='#d6dfe1';ctx.fillRect(0,0,w,h);
    const k=Math.min(w/1.16,h/.83),{a}=s.base;
    const at=v=>[w/2+((v.x-s.q[0])*Math.cos(a)+(v.y-s.q[1])*Math.sin(a))*k,h*.71-v.z*k];
    const b=s.body,n=s.model.names,point=i=>local(0,0,0).fromArray(b,3*i);
    function line(u,v,c,width){
      ctx.beginPath();ctx.moveTo(...u);ctx.lineTo(...v);ctx.strokeStyle=c;ctx.lineWidth=k*width;ctx.lineCap='round';ctx.stroke();
    }
    line([0,.71*h],[w,.71*h],'#86979e',.011);
    for(const l of ['L','R'])line(at(point(n.indexOf('F'+l+'_hip'))),at(point(n.indexOf('R'+l+'_hip'))),'#243a48',.095);
    for(const id of legs){
      const i=n.indexOf(id+'_hip'),q=3*n.length+4*(i+2);
      const foot=local(0,0,-.213).applyQuaternion(new T.Quaternion(b[q+1],b[q+2],b[q+3],b[q])).add(point(i+2));
      line(at(point(i)),at(point(i+1)),'#233348',.06);line(at(point(i+1)),at(point(i+2)),'#576b80',.048);
      line(at(point(i+2)),at(foot),'#122236',.032);
    }
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {render(s){if(s){state=s;draw()}},camera(){}};
}
