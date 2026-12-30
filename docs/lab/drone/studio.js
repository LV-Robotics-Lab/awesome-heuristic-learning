import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {vehicle} from './vehicle.js';
import {circuit} from './circuit.js';
import {start} from './layout.js';
import {data} from './starts.js';
import {reason} from './trace.js';

const model=data.model;
const style=new URL('./style.css',import.meta.url);
if(!document.querySelector('link[data-drone-css]')){
  const l=document.createElement('link');l.rel='stylesheet';l.dataset.droneCss='1';l.href=style;document.head.append(l);
}
const v=(...a)=>new T.Vector3(...a);
const distance=(a,b,i)=>Math.hypot(...[0,1,2].map(j=>a[i*3+j]-b[i*3+j]));
function map(canvas){
  canvas.width=360;canvas.height=286;
  const g=canvas.getContext('2d');
  return function draw(d,layout){
    const x=t=>180+88*t,y=t=>144-88*t;
    function stroke(color,width){g.strokeStyle=color;g.lineWidth=width;g.stroke()}
    function dot(u,h,r,fill){
      g.beginPath();g.arc(u,h,r,0,Math.PI*2);g.fillStyle=fill;g.fill();
    }
    function line(a,b,c,z,color,width){
      g.beginPath();g.moveTo(a,b);g.lineTo(c,z);stroke(color,width);
    }
    g.clearRect(0,0,360,286);g.lineCap='round';
    for(let i=-2;i<=2;i++){
      line(x(i),0,x(i),286,'#43637350',2);line(0,y(i),360,y(i),'#43637350',2);
    }
    const u=x(d.pose[0]),h=y(d.pose[1]);
    dot(u,h,88*model.radius,'#7cd8d517');stroke('#76beb984',2.5);
    g.beginPath();
    for(let i=0;i<d.trail.length;i+=3)g.lineTo(x(d.trail[i]),y(d.trail[i+1]));
    g.lineTo(u,h);stroke('#70e4c8',4);
    for(let i=0;i<4;i++){
      const k=3*i,known=!!(d.gates&(1<<i)),active=model.order[d.count]===i;
      const gate=known?layout.gates:model.nominal,q=known?layout.rotations:model.rotations;
      const pole=d.poles&(1<<i)?layout.poles:model.poles;
      dot(x(pole[k]),y(pole[k+1]),4,d.poles&(1<<i)?'#ff9571':'#bc937c');
      const a=x(gate[k]),b=y(gate[k+1]);
      const dx=-2*q[4*i+2]*q[4*i+3]*26,dy=(2*q[4*i+2]**2-1)*26;
      if(known)dot(x(model.nominal[k]),y(model.nominal[k+1]),6,'#ffa672');
      if(active){
        dot(a,b,32,'#c5e98b28');stroke('#dfff93',3);
      }
      line(a-dx,b-dy,a+dx,b+dy,known?'#e5f99a':'#8c9da5',5);
    }
    dot(u,h,12,'#17333a');dot(u,h,8,'#f4fff5');
    if(d.ready){
      const a=x(d.aim[0]),b=y(d.aim[1]);
      line(a-9,b,a+9,b,'#62fbda',4);line(a,b-9,a,b+9,'#62fbda',4);
    }
  };
}

function overlay(view,t,change){
  const hud=document.createElement('div');
  hud.className='dm-hud';
  hud.innerHTML='<div class="dm-card"><div class="dm-marks"></div><p></p><small></small></div>'+
    '<canvas class="dm-chart"></canvas><div class="dm-cameras"></div>';
  const [card,chart,views]=hud.children;
  const [marks,title,hint]=card.children;
  const draw=map(chart);
  chart.ariaLabel=t('Map as observed. The circle shows 70 cm sensor range.','观测地图，圆圈表示 70 厘米感知范围。');
  chart.setAttribute('role','img');
  for(const id of model.order){
    const mark=document.createElement('i');mark.textContent=id+1;marks.append(mark);
  }
  const options=[['follow',t('Chase','跟飞')],['course',t('Course','全场')],['detail',t('Close','近看')]];
  for(const [key,label] of options){
    const button=document.createElement('button');button.type='button';button.dataset.cam=key;
    button.textContent=label;button.onclick=()=>change(key);views.append(button);
  }
  function mode(cam){
    for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.cam===cam));
  }
  function pose(d,layout){
    draw(d,layout);
    const status=d.exit||d.disabled,active=model.order[d.count],known=d.gates&(1<<active);
    const last=d.checkpoints.at(-1);
    card.dataset.finish=status==='finish'?'yes':status?'no':'';
    for(let i=0;i<5;i++)marks.children[i].className=i<d.count?'passed':i===d.count?'active':'';
    let text,small;
    if(status||active==null){
      text=reason(status||'finish',t);
      small=last?t('G','门 ')+(last.gate+1)+' · '+(last.step/50).toFixed(2)+' s · '+d.count+'/5':
        t('No crossings','尚未过门');
    }else{
      if(known){
        const cm=distance(layout.gates,model.nominal,active)*100;
        text=t('Gate ','门 ')+(active+1)+' · Δ '+cm.toFixed(1)+' cm';
        const delta=d.view.delta;
        small=d.tracking?(delta?t('Aim shift ','目标偏移 ')+(Math.hypot(...delta)*100).toFixed(1)+' cm':
          t('Measured centre','实测门心')):t('Fixed line','保持原路线');
      }else{
        text=t('Gate ','门 ')+(active+1)+t(' · On map',' · 标称位置');
        small=t('Sense within 70 cm','70 厘米内感知');
      }
    }
    title.textContent=text;hint.textContent=small;
    card.title=t('Gate centre displacement in 3D. Orange shows the nominal opening.','门心三维位移，橙色虚线为标称开口。');
  }
  view.append(hud);
  return {mode,pose,destroy:()=>hud.remove()};
}

export function studio(view,id,initial){
  const t=(en,cn)=>initial.camera.zh?cn:en;
  const mark=sourceTrace(view.closest('.bench'),t,'racer.py');
  const scene=new T.Scene();
  scene.background=new T.Color(0x162a36);scene.fog=new T.FogExp2(0x162a36,.185);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.PerspectiveCamera(49,1,.007,22);camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.10;controls.maxDistance=8;
  controls.minPolarAngle=.02;controls.maxPolarAngle=Math.PI*.493;
  const sun=new T.DirectionalLight(0xfff1df,2.37);sun.position.set(-1.9,-2.4,4.1);
  const edge=new T.DirectionalLight(0xb6e6ff,1.84);edge.position.set(1.5,2.2,1.6);
  scene.add(sun,edge,new T.HemisphereLight(0xf4fbff,0x849ea9,1.66));
  const course=circuit(scene,model),cancel=new AbortController();
  let posing=false,frame=initial,mode='follow',layout,last,poseVehicle,dragged=false,scale=1;
  const hud=overlay(view,t,change);
  const body=v(),target=v(),eye=v(),delta=v(),line=v(),right=v();
  function render(){
    if(!layout||posing)return;
    course.visibility(camera,frame.drone,mode);renderer.render(scene,camera);
  }
  function cameraPose(d){
    body.fromArray(d.pose);
    posing=true;
    scene.fog.density=mode==='course'?.075:.166;
    if(mode==='course'){
      target.set(0,0,.73);eye.set(3.20,-1.03,2.4).multiplyScalar(scale);
    }else if(mode==='detail'){
      target.copy(body);target.z+=.005;
      eye.set(-.131,-.137,.107).multiplyScalar(scale);
    }else{
      // Estimate the heading from the recent measured trajectory. During
      // takeoff the nominal first gate supplies a stable initial bearing.
      const past=Math.max(0,d.trail.length-27);
      line.copy(body).sub(delta.fromArray(d.trail,past));line.z=0;
      const speed=line.length();
      if(speed<.035)line.set(model.nominal[0]-layout.pos[0],model.nominal[1]-layout.pos[1],0);
      line.normalize();
      right.set(line.y,-line.x,0);
      target.copy(body).addScaledVector(line,.085);
      const low=T.MathUtils.clamp((.59-body.z)/.48,0,1);
      target.z+=.065+.046*low+T.MathUtils.clamp(d.vel[2]*.035,-.074,.047);
      eye.copy(line).multiplyScalar(-.57).addScaledVector(right,.177-low*.124);
      eye.z=Math.max(.034,.22-.18*low-T.MathUtils.clamp(d.vel[2]*.095,-.107,.103));
      eye.multiplyScalar(scale);
    }
    if(dragged)camera.position.add(delta.copy(target).sub(controls.target));
    else camera.position.copy(target).add(eye);
    controls.target.copy(target);camera.lookAt(target);controls.update();posing=false;
  }
  function change(key){
    mode=key;dragged=false;hud.mode(key);cameraPose(frame.drone);render();
  }
  function home(){change('follow')}
  controls.addEventListener('start',()=>{dragged=true;hud.mode('')});
  controls.addEventListener('change',render);
  function pose(state){
    frame=state;
    const d=state.drone;
    if(last!==d.layout){layout=start(d.layout);last=d.layout;dragged=false;hud.mode(mode)}
    course.pose(d,layout);poseVehicle?.(d);
    hud.pose(d,layout);cameraPose(d);
    canvas.dataset.seed=d.layout;canvas.dataset.step=d.tick;canvas.dataset.sub=d.sub;
    canvas.dataset.gates=d.count;canvas.dataset.exit=d.exit;
    canvas.dataset.policy=d.tracking?'live':'fixed';
    mark(d.path,d.at);
    render();
  }
  function resize(){
    const width=view.clientWidth,height=view.clientHeight;
    if(!width||!height)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    scale=Math.max(1,1.23/camera.aspect);
    pose(frame);
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  const ready=vehicle(scene,cancel.signal).then(fn=>{
    if(cancel.signal.aborted)return;
    poseVehicle=fn;resize();
  });
  resize();
  return {pose,ready,home,liveSource:true,destroy(){
    cancel.abort();observer.disconnect();controls.dispose();hud.destroy();mark([],null);
    scene.traverse(o=>{
      o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();
    });
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
