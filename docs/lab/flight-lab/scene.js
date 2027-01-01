import * as T from '../vendor/three.module.min.js';
import {vehicle} from './vehicle.js';

const V=(...v)=>new T.Vector3(...v);
const tau=Math.PI*2;
const ink=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});
const steel=color=>new T.MeshStandardMaterial({color,roughness:.81});
function mesh(group,shape,m,pos){
  const o=new T.Mesh(shape,m);
  group.add(o);if(pos)o.position.copy(pos);
  return o;
}
function release(group){
  const shapes=new Set(),paints=new Set(),maps=new Set();
  group.traverse(obj=>{
    if(obj.isInstancedMesh)obj.dispose();
    if(obj.geometry)shapes.add(obj.geometry);
    if(obj.material){
      paints.add(obj.material);
      if(obj.material.map)maps.add(obj.material.map);
    }
  });
  for(const item of [...shapes,...paints,...maps])item.dispose();
  group.removeFromParent();
}
function boxes(group,items,material){
  if(!items.length)return;
  const obj=new T.InstancedMesh(new T.BoxGeometry(),material,items.length);
  const marker=new T.Object3D();
  items.forEach(([x,y,z,w,h,d,angle,color],i)=>{
    marker.position.set(x,y,z);marker.scale.set(w,h,d);marker.rotation.y=angle||0;
    marker.updateMatrix();obj.setMatrixAt(i,marker.matrix);
    if(color!=null)obj.setColorAt(i,new T.Color(color));
  });
  group.add(obj);
}
function hangar(world,center,w,d){
  const {x,z}=center;
  const floor=mesh(world,new T.PlaneGeometry(w,d),steel(0x415666),V(x,-.058,z));
  floor.rotation.x=-Math.PI*.5;
  const paint=[],beams=[],panels=[];
  for(let i=0;i<w;i+=2)
    paint.push([x-w/2+i,-.057,z,i%10?.011:.046,.001,d,0,i%10?0x506571:0x657886]);
  for(let j=0;j<d;j+=2)
    paint.push([x,-.057,z-d/2+j,w,.001,j%10?.011:.046,0,j%10?0x506571:0x657886]);
  for(const sign of [1,-1]){
    for(const along of [true,false]){
      const length=along?w:d;
      const bar=(list,a,y,b,width,height,depth,c)=>list.push([
        x+(along?a:(w/2-b)*sign),y,z+(along?(d/2-b)*sign:a),
        along?width:depth,height,along?depth:width,0,c
      ]);
      bar(beams,0,10,0,length,22,.2,0x2d4050);
      for(let i=0;i<length;i+=8){
        const k=i-length/2;
        bar(beams,k,10,.6,.38,22,.7,0x192733);
        bar(beams,k+4,1,.4,7.75,2,.3,0x1f3542);
        bar(panels,k+4,2,.6,7.89,.11,.08,0xde7850);
        bar(panels,k+4.05,10,.15,6.8,5,.11,0x7b9fb2);
        bar(panels,k+4.05,16,.15,6.8,.2,.11,0xc7ebff);
        for(let t=2;t<8;t+=2)bar(beams,k+t,10,.26,.065,6,.12,0x20303a);
        bar(beams,k+4,10,.35,8,.082,.13,0x243741);
        bar(beams,k+4,6.2,.35,8,.36,.58,0x172e3a);
        bar(panels,k,5,1,.076,2.6,.11,0xc7ebff);
      }
    }
  }
  for(let i=0;i<w;i+=8){
    const cx=x-w/2+i;
    beams.push([cx,20.5,z,.54,.58,d,0,0x1d2a31]);
    for(let j=0;j<d;j+=8)panels.push([cx+4,20.9,z-d/2+j+4,1,.15,5.6,0,0xcaf3ff]);
  }
  beams.push([x,21.5,z,w,.2,d,0,0x334757]);
  boxes(world,paint,ink(0xffffff));
  boxes(world,beams,steel(0xffffff));
  boxes(world,panels,ink(0xffffff));
}

function numberTag(n){
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=96;
  const c=canvas.getContext('2d');
  c.fillStyle='#162530';c.fillRect(0,0,192,96);
  c.fillStyle='#f8f6e8';c.textAlign='center';c.font='bold 78px monospace';
  c.fillText(String(n).padStart(2,'0'),95,75);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}
function gates(parent,course){
  const cages=[],floors=[],targets=[];
  for(let i=0;i<course.length;i++){
    const [x,y,z,angle]=course[i];
    const goal=new T.Group();
    parent.add(goal);goal.position.set(x,-z,y);goal.rotation.y=-angle;
    const front=new T.Group();goal.add(front);
    const trim=ink(0xff6d33),panel=ink(0xd44f28,{side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.15});
    const glare=ink(0xffe9bb);
    const rim=[],details=[],window=[];
    for(const s of [-1,1]){
      // The inner square measures 0.65 m. Soft outer screens mark the
      // 1.35 m frame bound, the bright band marks the centre plane.
      rim.push([0,.352*s,0,.091,.054,.758],[0,0,.352*s,.091,.65,.054]);
      rim.push([0,1.32*s,0,.105,.06,2.7],[0,0,1.32*s,.105,2.61,.06]);
      window.push([0,.8375*s,0,.004,1.025,2.7],[0,0,.8375*s,.004,.65,1.025]);
      for(let p=-1;p<=1;p+=.125){
        if(Math.abs(p)<.35)continue;
        if(Math.round(8*p)%2)details.push([-.054,p,1.32*s,.009,.074,.06]);
      }
      for(const b of [-1,1]){
        details.push([-.051,.348*s,.259*b,.01,.021,.103],[-.051,.258*s,.348*b,.01,.099,.021]);
        rim.push([0,1.215*s,.96*b,.072,.046,.36],[0,.957*s,1.215*b,.072,.36,.046]);
      }
      details.push([0,0,.545*s,.05,.06,.08]);
      floors.push([x-Math.sin(angle)*s*1.3,-z/2,y+Math.cos(angle)*s*1.3,.07,Math.max(.01,-z-2.68),.07,-angle,0x1d303d]);
      floors[floors.length-1][1]=Math.max(0,(-z-1.34)*.5);
    }
    boxes(front,rim,trim);boxes(front,details,glare);boxes(front,window,panel);
    const badge=mesh(front,new T.PlaneGeometry(.78,.39),ink(0xffffff,{map:numberTag(i+1)}),V(-.072,.919,0));
    badge.rotation.y=-Math.PI/2;
    cages.push({front,trim,panel,badge});
    targets.push(goal.position.clone());
    const [nx,ny]=course[(i+1)%course.length];
    const d=Math.hypot(nx-x,ny-y),h=Math.atan2(ny-y,nx-x);
    for(let j=0;j<d-1;j+=1.65){
      const k=(j+.45)/d;
      floors.push([x+k*(nx-x),-.049,y+k*(ny-y),.64,.01,.1,-h,0x84b4bf]);
    }
    for(let j=0;j<3;j++)for(const side of [-1,1]){
      const a=-.58-j*.28,b=.211*side;
      floors.push([x+a*Math.cos(angle)-b*Math.sin(angle),-.047,
        y+b*Math.cos(angle)+a*Math.sin(angle),.505,.008,.077,-angle+side*.48,0xf1ad63]);
    }
  }
  boxes(parent,floors,ink(0xffffff));
  return {targets,cages};
}

function line(parent,color,dashed=false){
  const shape=new T.BufferGeometry();
  const attr=new T.BufferAttribute(new Float32Array(3*256),3);
  shape.setAttribute('position',attr);shape.setDrawRange(0,0);
  const m=new T.LineBasicMaterial({color,depthTest:!dashed,transparent:true,opacity:dashed?.94:.8});
  const object=new T.Line(shape,m);
  object.frustumCulled=false;object.renderOrder=3;parent.add(object);
  return {attr,object,show(n){shape.setDrawRange(0,n);attr.needsUpdate=true;object.visible=n>1}};
}


export function createScene(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio||1));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.018,325);
  scene.background=new T.Color(0x4d6476);
  scene.fog=new T.FogExp2(0x456076,.012);
  const key=new T.DirectionalLight(0xfff7eb,2.21);
  key.position.set(10,17,-6);scene.add(key);
  const rim=new T.DirectionalLight(0xe1f0ff,1.17);
  rim.position.set(-7,4,4);scene.add(rim);
  scene.add(new T.HemisphereLight(0xeaf6ff,0x8b9ca4,1.51));
  const {body,pose}=vehicle();scene.add(body);
  const twin=vehicle(),tint=ink(0x72ecff,{transparent:true,opacity:.56,depthWrite:false});
  const trail=line(scene,0x72ecff,true);
  const cross=new T.ArrowHelper(V(1,0,0),V(),.35,0xffe982,.067,.058);
  const hit=mesh(scene,new T.TorusGeometry(.12,.009,8,32),ink(0xff6454,{depthTest:false}));
  hit.renderOrder=5;scene.add(twin.body,cross);
  const discard=new Set();
  twin.body.traverse(o=>{if(o.material){discard.add(o.material);o.material=tint;}});
  for(const m of discard)m.dispose();
  const shadow=mesh(scene,new T.CircleGeometry(.145,32),ink(0x081820,{transparent:true,opacity:.67,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  const trial=mesh(scene,new T.SphereGeometry(.033,16,10),ink(0xffe274,{transparent:true,opacity:.88,depthTest:false}));
  trial.renderOrder=4;
  const dot=mesh(scene,new T.SphereGeometry(.059,12,10),ink(0x91fce1));
  const previous=line(scene,0xfba66b);
  const markers=new T.Points(previous.object.geometry,new T.PointsMaterial({
    color:0xffb066,transparent:true,opacity:.73,size:.012,sizeAttenuation:true
  }));
  markers.frustumCulled=false;scene.add(markers);
  const paths=[];
  const target=V(),dir=V();
  let room,geometry,center,size,view='follow',yaw=0,pitch=.23,dist=.92,hold=null,last;
  function setCourse(course){
    if(room)release(room);
    room=new T.Group();scene.add(room);
    const box=new T.Box3();
    for(const [x,y,z] of course)box.expandByPoint(V(x,-z,y));
    center=box.getCenter(V());size=box.getSize(V());
    hangar(room,center,8*Math.ceil((size.x+42)/8),8*Math.ceil((size.z+42)/8));
    geometry=gates(room,course);
    last=null;
  }
  function path(history,f){
    const {at,committed,trials,goal}=f;
    const end=Math.max(0,at-(committed?0:1));
    const span=view==='track'?end:Math.min(end,73);
    let n=0;
    const step=Math.max(1,Math.ceil(span/252));
    for(let i=end-(view==='track'?0:2);i>=end-span;i-=step){
      const p=history.frames[i].state;
      previous.attr.setXYZ(n++,p[6],-p[8]+.002,p[7]);
    }
    previous.show(n);
    markers.visible=n>1&&view!=='track'&&view!=='fpv';
    previous.object.visible=n>1&&view==='track';
    const [x,y,z,a]=history.gates[goal],cs=Math.cos(a),sn=Math.sin(a);
    while(paths.length<trials.length)paths.push(line(scene,0x7ef4e4,true));
    paths.forEach((data,i)=>{
      const p=trials[i];
      if(!p){data.show(0);return}
      const current=i===trials.length-1;
      data.object.material.opacity=current?1:.4;
      data.object.material.color.set(current?0xffffff:0x60f7e0);
      data.attr.setXYZ(0,f.before[6],-f.before[8],f.before[7]);
      let n=1;
      for(let k=0;k<p.length;k+=3*Math.ceil(p.length/750)){
        data.attr.setXYZ(n++,x+cs*p[k]-sn*p[k+1],-z-p[k+2],y+sn*p[k]+cs*p[k+1]);
      }
      data.attr.setXYZ(n++,x+cs*p.at(-3)-sn*p.at(-2),-z-p.at(-1),y+sn*p.at(-3)+cs*p.at(-2));
      data.show(n);
    });
  }
  function comparison(f,history){
    const {peer}=f,p=history.pair;
    hit.visible=cross.visible=twin.body.visible=false;trail.show(0);
    if(!peer)return;
    const {s,k,gap,angles,done,old}=peer;
    const color=p.copying?0xff9862:0x75f3ff;
    tint.color.set(color);trail.object.material.color.set(color);
    // The peer is a separate rollout. Keep the real scale and the exact separation.
    twin.pose(s,angles,-1);tint.color.set(color);tint.opacity=.58;
    if(peer.point===58)twin.body.position.set(s[58],-s[60],s[59]);
    twin.body.visible=(!old&&gap>.012)||old;
    const span=Math.min(k,view==='track'?k:70),stride=Math.max(1,Math.ceil(span/240));
    let n=0;
    for(let a=k;a>=k-span;a-=stride){
      const u=p.other.frames[a],j=a===k?peer.point:6;
      trail.attr.setXYZ(n++,u[j],-u[j+2],u[j+1]);
    }
    trail.show(twin.body.visible?n:0);
    if(done&&s[55]){
      hit.visible=true;hit.position.copy(twin.body.position);
    }else if(f.judged&&f.result[55]){
      hit.visible=true;hit.position.set(f.result[58],-f.result[60],f.result[59]);
    }
    if(f.at>100&&f.at<=120&&p.air.value){
      cross.visible=true;
      const v=V(p.air.xx-p.air.x,0,p.air.yy-p.air.y).normalize();
      cross.setDirection(v);
      cross.position.copy(body.position).addScaledVector(v,-.24);cross.position.y+=.18;
    }
  }
  function render(){
    if(!last||signal.aborted)return;
    const {f,history}=last;
    const {state:s,gate,goal}=f;
    const pos=body.position;
    const upper=view==='track';
    const pilot=view==='fpv';
    const axis=view==='gate';
    body.visible=!upper&&!pilot;
    dot.visible=upper;dot.position.copy(pos);dot.scale.setScalar(10);
    camera.up.set(0,1,0);
    const fov=pilot?82:axis?40:upper?43:50;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    if(upper){
      const r=Math.max(16,(size.x+12)/camera.aspect,size.z+12);
      dir.set(Math.sin(yaw),0,Math.cos(yaw));
      camera.position.copy(center).addScaledVector(dir,.58*r).add(V(0,1.42*r,0));
      camera.lookAt(center);
    }else if(pilot){
      // This is a tilted camera attached to the body.
      // The controller still uses the numerical observation.
      dir.set(1,.62,0).normalize().applyQuaternion(body.quaternion);
      camera.up.set(-.62,1,0).normalize().applyQuaternion(body.quaternion);
      camera.position.copy(pos).addScaledVector(dir,.065);
      camera.lookAt(target.copy(camera.position).add(dir));
    }else{
      let forward;
      if(axis||Math.hypot(s[9],s[10])<1.3)forward=history.gates[axis?goal:gate][3];
      else forward=Math.atan2(s[10],s[9]);
      const offset=forward+yaw;
      dir.set(Math.cos(offset),0,Math.sin(offset));
      if(axis){
        const aim=geometry.targets[goal],a=history.gates[goal][3];
        dir.set(Math.cos(a),0,Math.sin(a));
        const look=Math.max(0,target.copy(aim).sub(pos).dot(dir));
        camera.position.copy(pos).addScaledVector(dir,-(1.36+Math.min(look,8)*.18));
        camera.position.y+=.21;
        target.copy(pos).lerp(aim,Math.min(.5,.77/(look+.8)));
        target.y+=.05;camera.lookAt(target);
      }else{
        const tilt=Math.max(-.29,Math.min(.33,Math.atan2(-s[11],Math.max(4,Math.hypot(s[9],s[10])))));
        const rise=pitch-.49*tilt;
        camera.position.copy(pos).addScaledVector(dir,-dist*Math.cos(rise));
        camera.position.y=Math.max(.075,pos.y+dist*Math.sin(rise));
        target.copy(pos).addScaledVector(dir,dist*.57);
        target.y+=dist*(.076+.42*tilt);
        camera.lookAt(target);
      }
    }
    const close=V().subVectors(camera.position,pos);
    const radius=close.lengthSq();
    for(let i=0;i<geometry.cages.length;i++){
      const {front,trim,panel}=geometry.cages[i],p=geometry.targets[i];
      const selected=i===gate;
      const cleared=f.passed&&i===goal;
      // Only cull a frame behind the quad when it would slice through
      // the chase camera. Its physics and the clearance tests are unchanged.
      const off=target.copy(p).sub(pos),along=off.dot(close);
      front.visible=upper||pilot||!(along>0&&along<radius+.1&&off.lengthSq()<radius+2.1);
      trim.color.set(cleared?0x79ffbc:selected?0xff6829:0x66ded2);
      panel.color.set(cleared?0x67ffe1:selected?0xff5f1f:0x438c9d);
      panel.opacity=selected?.27:.125;
      front.scale.setScalar(upper?1.35:1);
      if(!upper&&p.distanceTo(camera.position)>52)front.visible=false;
    }
    if(hit.visible)hit.quaternion.copy(camera.quaternion);
    renderer.render(scene,camera);
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.updateProjectionMatrix();render();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  canvas.addEventListener('pointerdown',e=>{
    if(view!=='follow'&&view!=='track')return;
    hold=[e.pointerId,e.clientX,e.clientY,yaw,pitch];
    canvas.setPointerCapture(e.pointerId);
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!hold||hold[0]!==e.pointerId)return;
    yaw=hold[3]+(e.clientX-hold[1])*.011;
    pitch=Math.max(-.25,Math.min(1.24,hold[4]+(e.clientY-hold[2])*.008));
    render();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>hold=null,{signal});
  canvas.addEventListener('wheel',e=>{
    if(view!=='follow'||!e.shiftKey)return;
    e.preventDefault();dist=Math.max(.68,Math.min(8,dist*Math.exp((e.deltaY||e.deltaX)*.001)));
    render();
  },{signal,passive:false});
  signal.addEventListener('abort',()=>{
    observer.disconnect();release(scene);renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {
    setCourse,
    camera(mode){view=mode;yaw=0;pitch=.23;dist=.92},
    draw(history,f){
      last={f,history};
      pose(f.state,f.angles,f.rotor);
      shadow.position.copy(body.position);shadow.position.y=-.038;
      shadow.material.opacity=.64/(1+.65*Math.abs(body.position.y));
      trial.visible=!!f.peek;
      if(f.peek)trial.position.set(f.peek[0],-f.peek[2],f.peek[1]);
      path(history,f);
      comparison(f,history);
      render();
    }
  };
}
