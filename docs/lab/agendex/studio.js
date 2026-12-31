import {movingSupports,motionInspector} from './deck.js';
import {sourceTrace} from '../jepa2265/trace.js';
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

if(!document.querySelector('link[data-agendex]')){
  const css=document.createElement('link');css.rel='stylesheet';css.dataset.agendex='';
  css.href=new URL('./style.css',import.meta.url);document.head.append(css);
}

const V=(...v)=>new T.Vector3(...v);
function surface(s){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(s.v,3));
  geometry.setIndex(new T.BufferAttribute(s.f,1));
  geometry.computeVertexNormals();
  const table=s.body==='world',mug=s.body==='target',pad=s.color==='#313944';
  const mat=new T.MeshStandardMaterial({
    color:s.color,roughness:table?.96:mug?.36:pad?.66:.43,
    metalness:table||mug?.01:pad?.15:.23,flatShading:table
  });
  const mesh=new T.Mesh(geometry,mat);
  mesh.castShadow=!table;mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;
  return mesh;
}
function lighting(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const light=new T.DirectionalLight(0xfff6e8,2.5);
  light.position.set(.98,-.83,1.65);light.target.position.set(.32,0,.14);
  light.castShadow=true;light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-.65,right:.65,top:.72,bottom:-.72,near:.16,far:3.0});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.00006;light.shadow.normalBias=.0004;
  scene.add(light,light.target);
  scene.add(new T.HemisphereLight(0xdfecff,0xc4cede,1.28));
  const rim=new T.DirectionalLight(0xe1f5ff,1.82);
  rim.position.set(-.25,.92,.87);scene.add(rim);
  const fill=new T.DirectionalLight(0xfff0d8,.7);
  fill.position.set(-.42,-.7,.12);scene.add(fill);
}
function dots(data,color,size){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(data,3));
  const points=new T.Points(geo,new T.PointsMaterial({color,size}));
  points.matrixAutoUpdate=false;
  return points;
}
function makeGrid(){
  // Small 50 mm fiducials on the exact tabletop. No collision shapes.
  const pos=[];
  for(let x=-3;x<=18;x++)for(let y=-9;y<=9;y++){
    const a=.05*x,b=.05*y,s=x%2===0&&y%2===0?.003:.0014;
    pos.push(a-s,b,.0001,a+s,b,.0001,a,b-s,.0001,a,b+s,.0001);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  return new T.LineSegments(geometry,new T.LineBasicMaterial({color:0x92a8aa,transparent:true,opacity:.44}));
}

function inspector(view,initial,t){
  const lines=initial.raw.split('\n').slice(1);
  let info,values,sequence,shown;
  return frame=>{
    if(!info){
      const row=view.closest('.bench')?.querySelectorAll('.listing .comment')[2];
      if(!row)return;
      info=document.createElement('div');
      info.className='ag-grip-data';
      values=document.createElement('code');
      const box=document.createElement('details'),title=document.createElement('summary');
      title.textContent=t('Python lines visited in step()','step() 实际执行的 Python 行');
      sequence=document.createElement('pre');
      box.append(title,sequence);info.append(values,box);row.append(info);
    }
    const c=frame.grasp.control;
    if(!c){info.hidden=true;shown=null;return}
    info.hidden=false;
    if(shown===c)return;
    shown=c;
    const dx=c.applied[0]*1000,dy=c.applied[1]*1000;
    values.textContent=t('Wrap gain  ','包握增益  ')+c.initial_gain.toFixed(4)+' → '+c.gain.toFixed(4)+'\n'+
      t('Reach correction  ','手臂修正  ')+'['+dx.toFixed(2)+', '+dy.toFixed(2)+'] mm';
    sequence.textContent=c.lines.map(n=>n+'  '+lines[n-1].trim()).join('\n');
  };
}

export function studio(view,id,initial){

  const t=(en,cn)=>initial.zh?cn:en;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  canvas.setAttribute('aria-label',t('XHand and xArm7 lifting a mug. Drag to orbit, scroll to zoom.','XHand 与 xArm7 抓杯。拖动旋转，滚动缩放。'));
  view.replaceChildren(canvas);
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(34,1,.005,12);
  camera.up.set(0,0,1);camera.position.set(.8,-1.21,.6);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.21;controls.maxDistance=2.8;
  controls.minPolarAngle=.05;controls.maxPolarAngle=Math.PI*.52;
  lighting(scene,renderer);
  const objects=initial.shapes.map(s=>[s.i,surface(s),s.body]);
  for(const [,mesh] of objects)scene.add(mesh);
  const grid=makeGrid();scene.add(grid);
  const moving=initial.kind?movingSupports(scene,view,initial,t,surface,dots):null;
  const table=moving?null:dots(initial.environment,0x74a6ac,.0035);
  const cups=Object.fromEntries(Object.entries(initial.local).map(([i,xyz])=>[i,dots(xyz,0xff8749,.0018)]));
  if(table)scene.add(table);
  scene.add(...Object.values(cups));
  let autoPose=false;
  const render=()=>renderer.render(scene,camera);
  const inspect=(moving?motionInspector:inspector)(view,initial,t);
  const panel=view.closest('.bench');
  const mark=moving?sourceTrace(panel,t,'dynamic_grasping/candidate4.py','cloud_grasp/policy.py'):
    sourceTrace(panel,t,'cloud_grasp/policy.py','cloud_grasp/tri.json');
  const menu=document.createElement('div');
  menu.className='ag-views';menu.setAttribute('role','group');
  menu.setAttribute('aria-label',t('View','视角'));view.append(menu);
  let mode='auto',cloud=false,manual=false,current=initial;
  const cameraButtons={};
  function button(label,fn){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.onclick=fn;menu.append(b);return b;
  }
  function home(){manual=false;pose(current)}
  for(const [key,name] of [['auto',t('Auto','自动')],['arm',t('Arm','全景')],['grip',t('Grip','特写')]]){
    cameraButtons[key]=button(name,()=>{mode=key;home()});
  }
  const points=button(t('Cloud','点云'),()=>{cloud=!cloud;pose(current)});
  points.title=t('Show all 8,192 mug samples and 32,768 support samples','查看 8,192 个杯子采样点和 32,768 个支撑面采样点');
  function buttonState(){
    for(const [key,button] of Object.entries(cameraButtons))button.setAttribute('aria-pressed',String(mode===key&&!manual));
    points.setAttribute('aria-pressed',String(cloud));
  }
  controls.addEventListener('start',()=>{manual=true;buttonState()});
  controls.addEventListener('change',()=>{if(!autoPose)render()});
  function pose(frame){
    current=frame;
    const {rot:R,pos:p,grasp}=frame;
    inspect(frame);
    mark(grasp.control?.lines);
    buttonState();
    if(table)table.visible=cloud;
    moving?.paint(frame,cloud);grid.visible=!cloud;
    for(const [idx,points] of Object.entries(cups))points.visible=cloud&&+idx===grasp.index;
    for(const [i,obj,body] of objects){
      const a=i*9,b=i*3;
      obj.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
      if(body==='target'){
        const cup=cups[grasp.index];
        // Cloud view preserves the last sensor reading until world_object runs again.
        const seen=grasp.cloudPose;
        if(seen){
          const {rot:r,pos:x}=seen;
          cup.matrix.set(r[0],r[1],r[2],x[0],r[3],r[4],r[5],x[1],r[6],r[7],r[8],x[2],0,0,0,1);
        }else cup.matrix.copy(obj.matrix);
        cup.matrixWorldNeedsUpdate=true;
      }
      obj.visible=!cloud||!(body==='target'||body==='world');
    }
    if(!manual){
      const sec=moving?Math.max(0,grasp.t/120):parseFloat(frame.time);
      const blend=mode==='arm'?0:mode==='grip'?1:T.MathUtils.smoothstep(sec,.42,1.48);
      const mug=V().fromArray(p,3*initial.target),palm=V().fromArray(p,3*initial.palm);
      const grip=mug.clone().lerp(palm,.42);grip.z+=.012;
      const narrow=camera.aspect<1.22;
      const center=(moving?V(.31,.015,.28):V(.27,-.035,narrow?.302:.29)).lerp(grip,blend);
      const full=(moving?V(1.0,-.93,.68):V(.52,-1.23,.41)).multiplyScalar(narrow?1.12:1);
      const delta=V(.335,-.42,.21).multiplyScalar(Math.max(1,1.35*palm.distanceTo(mug)/.255));
      const offset=full.lerp(delta,blend).multiplyScalar(Math.max(1,1.04/camera.aspect));
      controls.target.copy(center);
      camera.position.copy(center.add(offset));
    }
    autoPose=true;controls.update();autoPose=false;render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    pose(current);
  }
  const observer=new ResizeObserver(resize);observer.observe(view);resize();
  return {pose,home,liveSource:true,destroy(){
    observer.disconnect();controls.dispose();
    scene.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    moving?.remove();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();menu.remove();
  }};
}
