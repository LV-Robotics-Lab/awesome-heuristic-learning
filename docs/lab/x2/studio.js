import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

// Local shell transforms have already been folded into the source vertices.
// Both copies get the same body-space mesh, camera and world coordinates.
function robot(shapes,meshes,ref,geometry,bodies,linear){
  const root=new T.Group(),parts=[];
  for(const {i,mesh,color} of shapes){
    let g=geometry[mesh];
    if(!g){
      g=geometry[mesh]=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(meshes[mesh].v,3));
      g.setIndex(new T.BufferAttribute(meshes[mesh].f,1));
      g.computeVertexNormals();
    }
    const tint=new T.Color().setRGB(...color.slice(0,3),linear?T.LinearSRGBColorSpace:T.SRGBColorSpace);
    if(ref)tint.lerp(new T.Color(color[0]<.5?0x0a5c82:0x2393c7),.87);
    const mat=new T.MeshStandardMaterial({color:tint,metalness:ref ? .17 : .22,
      roughness:ref ? .42 : .37,emissive:ref?0x011623:0x040404});
    const m=new T.Mesh(g,mat);
    m.matrixAutoUpdate=false;
    m.renderOrder=ref?2:1;
    root.add(m);parts.push([i+bodies*ref,m]);
  }
  return {root,pose(pos,rot){
    for(const [i,m] of parts){
      const p=3*i,r=9*i;
      m.matrix.set(
        rot[r],rot[r+1],rot[r+2],pos[p],
        rot[r+3],rot[r+4],rot[r+5],pos[p+1],
        rot[r+6],rot[r+7],rot[r+8],pos[p+2],0,0,0,1);
      m.matrixWorldNeedsUpdate=true;
    }
  },ghost(on){
    for(const [,m] of parts){
      const a=m.material;
      a.transparent=on;a.opacity=on ? .19 : 1;a.depthWrite=!on;a.needsUpdate=true;
    }
  }};
}

function ground(scene,bodies,anchors){
  const floor=new T.Mesh(new T.PlaneGeometry(16,16),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){
        vec2 c=p*4.;
        vec2 d=abs(fract(c+.5)-.5)/max(fwidth(c),vec2(.0001));
        float line=1.-smoothstep(.12,1.05,min(d.x,d.y));
        float shade=1.-smoothstep(.2,3.7,length(p));
        vec3 col=mix(vec3(.026,.04,.047),vec3(.074,.106,.118),shade*.86+line*.4);
        gl_FragColor=vec4(col+line*.038,shade*.84);
        #include <colorspace_fragment>
      }`
  }));
  floor.position.z=-.009;scene.add(floor);
  // Analytical soft contact shading. No extra collision surfaces.
  const tex=document.createElement('canvas');
  tex.width=tex.height=128;
  const ctx=tex.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [p,c] of [[0,1],[.38,.7],[.8,.12],[1,0]])g.addColorStop(p,'rgba(0,0,0,'+c+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const shadowTexture=new T.CanvasTexture(tex);
  function blob(x,y){
    const item=new T.Mesh(new T.PlaneGeometry(x,y),new T.MeshBasicMaterial({
      map:shadowTexture,transparent:true,depthWrite:false}));
    item.renderOrder=.5;
    scene.add(item);return item;
  }
  const shadows=[blob(.94,.92),blob(.44,.29),blob(.44,.29)];
  const n=vec(0,0,1);
  return (positions,j,info)=>{
    const [w,x,y,z]=j?[1,0,0,0]:info.slope||[1,0,0,0];
    const [cx,cy]=j?[0,0]:info.origin||[0,0];
    floor.quaternion.set(x,y,z,w);
    n.set(0,0,1).applyQuaternion(floor.quaternion);
    const height=(px,py)=>-((px-cx)*n.x+(py-cy)*n.y)/n.z;
    floor.position.z=height(0,0)-.009;
    anchors.forEach((id,k)=>{
      const at=(id+bodies*j)*3;
      const m=shadows[k];
      const px=positions[at],py=positions[at+1],pz=height(px,py);
      m.quaternion.copy(floor.quaternion);
      m.position.set(px,py,pz-.004);
      m.material.opacity=k ? .8*Math.max(.05,1-(positions[at+2]-pz)*4) : .26;
    });
  };
}

function interfaceBox(view,t){
  const box=document.createElement('div');
  box.className='x2-overlay';
  const add=(tag,cls,label)=>{
    const el=document.createElement(tag);
    el.textContent=label;el.className='x2-'+cls;box.append(el);return el;
  };
  const label=add('span','measured',t('Robot','仿真机器人'));
  const goal=add('span','goal',t('Target','参考动作'));
  const toggle=add('button','align',t('Overlay','重叠对比'));
  toggle.type='button';
  const bend=add('span','bend',''),target=add('span','reference','');
  const degree=x=>x==null?'–':(x*180/Math.PI).toFixed(1)+'°';
  const seen=()=>document.createElement('span');
  const actual=seen(),motor=seen(),plan=seen();
  bend.append(actual,motor,plan);
  const sensed=seen();
  const progress=add('span','progress','');
  const spike=add('b','impact',t('Push · 0.5 m/s','推扰 · 0.5 米/秒'));
  spike.hidden=true;
  view.append(box);
  return {box,toggle,refresh({step,result,hit,k,issued,sim,shove,loss,dropped,active,clip,revision,sensorKnee,observerKnee,leftKnee,requested,key},pair){
    if(leftKnee){
      if(revision===91){
        if(!sensed.parentElement)bend.insertBefore(sensed,motor);
        sensed.textContent=key==='C140'?t('Est. ','估计 ')+degree(observerKnee):t('Sensor ','读数 ')+degree(sensorKnee);
        sensed.classList.toggle('lit',key==='C133'||key==='C140');
      }
      actual.textContent=t('L knee ','左膝 ')+degree(leftKnee[0]);
      motor.textContent=t('Motor ','电机 ')+degree(leftKnee[1]);
      plan.textContent=t('Plan ','规划 ')+degree(requested);
      target.textContent=t('L knee ','左膝 ')+degree(leftKnee[2]);
      actual.classList.toggle('lit',revision===82?key==='E159':key==='E190');
      motor.classList.toggle('lit',revision===82?key==='E151'||key==='E157':key==='E182'||key==='E188');
      plan.classList.toggle('lit',key==='C82'||key==='C140'||key==='E143'||key==='E169');
    }
    toggle.textContent=pair?t('Overlay','重叠对比'):t('Side by side','并排对比');
    toggle.setAttribute('aria-pressed',String(!pair));
    box.classList.toggle('paired',pair);
    label.textContent=t('Robot','仿真机器人');
    goal.textContent=t('Target','参考动作');
    const held=clip||revision?active===false&&sim>0:issued<k;
    const text=result?(result.done ? t('Complete','完成'):result.fail==='fell'?t('Fell','跌倒'):t('Stopped','停止')):
      (held&&step<500?t('Hold · ','保持 · '):'')+Math.floor(sim/4)+' / 500';
    if(progress.textContent!==text)progress.textContent=text;
    const showPush=hit!==null&&k-hit<25;
    const showLoss=loss!=null&&k-loss<20;
    spike.hidden=!showPush&&!showLoss;
    if(shove&&showPush)spike.textContent=t('Push · ','推扰 · ')+shove.magnitude.toFixed(2)+' m/s';
    else if(showLoss)spike.textContent=t('Command lost · ','丢包 · ')+dropped;
  }};
}

export function studio(view,id,initial){
  const t=(en,cn)=>initial.camera.zh?cn:en;
  const {camera:{body,height},bodies=35,shadows=[1,8,15]}=initial;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(27,1,.04,24);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.autoClear=false;
  const canvas=renderer.domElement;
  canvas.className='robot-view x2-robot';
  canvas.setAttribute('aria-label',(body||'X2')+t(' simulation and reference at matching times',' 仿真与同一时刻的参考动作'));
  view.append(canvas);
  const ui=interfaceBox(view,t);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.maxPolarAngle=Math.PI*.495;controls.minPolarAngle=.17;
  controls.minDistance=1.05;controls.maxDistance=10;
  const light=(color,intensity,x,y,z)=>{
    const sun=new T.DirectionalLight(color,intensity);
    sun.position.set(x,y,z);scene.add(sun);
  };
  scene.add(new T.HemisphereLight(0xfafaff,0xa0b9c7,1.35));
  light(0xfff1dd,2.4,2,-3,4.4);
  light(0xb0d9fe,2.7,-2,2.5,3.1);
  light(0xffe4d0,.6,2,2,.8);
  const linear=['unitree_h1','t2','booster'].includes(initial.camera.clip);
  const mats={},actual=robot(initial.shapes,initial.meshes,0,mats,bodies,linear);
  const reference=robot(initial.shapes,initial.meshes,1,mats,bodies,linear);
  scene.add(actual.root,reference.root);
  const shade=ground(scene,bodies,shadows);
  // The disturbance is a world-space root delta-v. Keep the arrow fixed
  // to this direction when the camera orbits. It is absent in clean clips.
  const arrow=body?new T.ArrowHelper(vec(1,0,0),vec(),.42,0xff8026,.10,.062):null;
  if(arrow){
    arrow.visible=false;
    scene.add(arrow);
  }
  let w=0,h=0,frame=null,pair=true,scale=1,destroyed=false;
  function render(){
    if(!w||!h||!frame||destroyed)return;
    const halves=pair?2:1;
    renderer.setScissorTest(true);
    for(let i=0;i<halves;i++){
      const left=Math.floor(i*w/halves),width=Math.floor((i+1)*w/halves)-left;
      renderer.setViewport(left,0,width,h);renderer.setScissor(left,0,width,h);
      renderer.clear();
      actual.root.visible=!pair||!i;reference.root.visible=!pair||!!i;
      shade(frame.pos,i,frame.x2);
      if(arrow){
        const {shove,k,hit}=frame.x2;
        arrow.visible=!i&&!!shove&&k-hit<25;
        if(arrow.visible){
          const theta=shove.angle*Math.PI/180;
          const dir=vec(Math.cos(theta),Math.sin(theta),0);
          const n=shadows[0]*3;
          const front=dir.dot(camera.position.clone().sub(controls.target))>0;
          arrow.position.fromArray(frame.pos,n).addScaledVector(dir,front ? .17:-.59);
          arrow.setDirection(dir);
        }
      }
      renderer.render(scene,camera);
    }
    renderer.setScissorTest(false);
  }
  function home(){
    controls.target.set(.03,initial.camera.clip==='dance' ? .074 : .006,height?height*.91:.65);
    camera.position.copy(vec(1,-.38,.225).normalize().multiplyScalar(scale)).add(controls.target);
    controls.update();render();
  }
  function resize(){
    w=view.clientWidth;h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
    renderer.setSize(w,h,false);
    camera.aspect=w/(pair?2:1)/h;
    camera.updateProjectionMatrix();
    const width=height?1.64*height:initial.camera.clip==='dance'?1.62:1.25;
    const vertical=(height?2.08*height:initial.camera.clip==='dance'?1.58:1.48)*h/Math.max(130,h-65);
    const distance=Math.max(vertical,width/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360));
    if(frame)camera.position.sub(controls.target).multiplyScalar(distance/scale).add(controls.target);
    scale=distance;
    render();
  }
  function pose(s){
    frame=s;
    actual.pose(s.pos,s.rot);reference.pose(s.pos,s.rot);
    ui.refresh(s.x2,pair);render();
  }
  ui.toggle.onclick=()=>{
    pair=!pair;reference.ghost(!pair);
    ui.refresh(frame.x2,pair);resize();
  };
  controls.addEventListener('change',render);
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();home();pose(initial);
  return {pose,home,destroy(){
    destroyed=true;
    observer.disconnect();controls.dispose();
    scene.traverse(o=>{
      o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();
    });
    renderer.dispose();renderer.forceContextLoss();canvas.remove();ui.box.remove();
  }};
}
