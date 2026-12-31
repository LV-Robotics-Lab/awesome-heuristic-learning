
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {disposeTree,mountProxies,loadRobot,loadRoom} from './meshes.js';

const V=(...p)=>new T.Vector3(...p);
const smooth=(lo,hi,t)=>T.MathUtils.smoothstep(t,lo,hi);
function line(points,color,opacity=1){
  const geo=new T.BufferGeometry().setFromPoints(points);
  return new T.Line(geo,new T.LineBasicMaterial({color,opacity,transparent:opacity<1}));
}
function circle(r,color,width,opacity){
  const geo=new T.RingGeometry(r-width,r,80);
  return new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity,depthWrite:false}));
}

function floor(scene){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#af9e87';ctx.fillRect(0,0,1024,1024);
  const colors=['#d8cbb8','#d3c3af','#d1bfaa','#d9cdbb','#d9cab8'];
  for(let i=0;i<16;i++)for(let j=-1;j<5;j++){
    const h=64*i,x=320*j+i*83%320;
    ctx.fillStyle=colors[(i*3+j+1)%colors.length];
    ctx.fillRect(x+1,h+1,319,63);
    ctx.strokeStyle='#a9815b12';
    for(let k=0;k<24;k++){
      const y=h+(k*27+i*18+j*11)%60;
      ctx.beginPath();ctx.moveTo(x+1,y);ctx.bezierCurveTo(x+97,y+2,x+188,y-3,x+318,y+1);ctx.stroke();
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const tile=new T.Mesh(new T.PlaneGeometry(4.7,3.28),new T.MeshStandardMaterial({map,roughness:.94}));
  tile.position.set(.08,-.25,-.0004);tile.receiveShadow=true;scene.add(tile);
  const plinth=new T.Mesh(new T.BoxGeometry(4.7,3.28,.065),new T.MeshStandardMaterial({color:0xa49482}));
  plinth.position.set(.08,-.25,-.034);scene.add(plinth);
}

function overlay(scene,info){
  const rings=new T.Group();
  rings.add(circle(.08,0x008569,.006,.95),circle(.071,0x18a98c,.071,.13));
  for(let k=0;k<2;k++){
    const l=line([V(-.013,0,.001),V(.013,0,.001)],0x075742);
    l.rotation.z=Math.PI*.5*k;rings.add(l);
  }
  rings.position.fromArray(info.target);rings.position.z+=.0013;scene.add(rings);
  const track=new T.Group(),markers=new T.Group(),indicator=new T.Group();
  for(const P of info.tracks){
    const points=P.map(p=>V(p[0],p[1],.005));
    track.add(line(points,0x287780,.94));
    for(let j=0;j<points.length;j+=5){
      const dot=circle(.014,0x145962,.014,.84);
      dot.position.copy(points[j]);track.add(dot);
    }
  }
  indicator.add(circle(.102,0xff912e,.008,.99));
  scene.add(track,markers,indicator);
  const dots=[];
  const colors=[0x188af9,0xfd6b1d,0x00c387];
  const sphere=new T.SphereGeometry(1,10,7), stem=new T.CylinderGeometry(.00055,.00055,1,6).rotateX(Math.PI/2);
  const mats=colors.map(color=>new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.94}));
  const z=V(0,0,1);
  function paint(s,o,focus,contact){
    indicator.position.copy(o);indicator.position.z=s.object[2]+.002;
    indicator.visible=focus<.66;
    track.visible=s.cursor<0||s.stage==='approach'||s.stage==='drive'||s.stage==='start';
    markers.visible=focus>.48||contact;
    for(let i=0;i<s.contacts.length;i++){
      if(i>=dots.length){
        const a=new T.Mesh(sphere,mats[0]),b=new T.Mesh(stem,mats[0]);
        a.renderOrder=8;b.renderOrder=7;markers.add(a,b);dots.push([a,b]);
      }
      const c=s.contacts[i],[a,b]=dots[i];
      a.material=b.material=mats[c.hand?1:c.support?2:0];
      a.visible=true;b.visible=contact;
      a.position.fromArray(c.pos);a.scale.setScalar(.0016+.00085*Math.min(2,Math.sqrt(Math.abs(c.force))));
      const n=V(...c.normal).normalize(),length=.009+Math.min(8,Math.abs(c.force))*.002;
      b.position.copy(a.position).addScaledVector(n,length/2);
      b.scale.z=length;b.quaternion.setFromUnitVectors(z,n);
    }
    for(let i=s.contacts.length;i<dots.length;i++)dots[i][0].visible=dots[i][1].visible=false;
  }
  return {paint,clean:()=>{
    for(const node of [track,indicator,rings,markers]){scene.remove(node);disposeTree(node)}
    sphere.dispose();stem.dispose();for(const m of mats)m.dispose();
  }};
}

function composition(s,mode,aspect,goal){
  const body=V(s.at[0],s.at[1],.87),o=V(...s.object);o.z+=.023;
  const grasp=V(...s.hand),centre=body.clone().lerp(o,.25);centre.z=.82;
  const aspectScale=Math.max(1,1.18/aspect);
  let focus=1-smooth(.12,.5,grasp.distanceTo(o)),rot=smooth(-.92,-.36,o.y);
  let far=V(.12,2.78,1.08).multiplyScalar(1.25*aspectScale);
  if(s.stage==='start'||s.stage==='approach'){
    centre.x=.20+(body.x-.2)*.18;centre.y=-.64;centre.z=.92;
    far=V(.55,3.26,1.08).multiplyScalar(Math.max(1.1,1.94/aspect));
    focus=0;
  }
  if(s.stage==='fold'||s.stage==='drive')focus=.08;
  if(s.stage==='place')focus=.08+.92*(1-smooth(.09,.33,Math.hypot(o.x-goal.x,o.y-goal.y)));

  if(s.stage==='retreat')focus=Math.max(.36,focus);
  if(s.stage==='score'||s.done)focus=.99;
  if(mode==='room'){focus=0;centre.set(.08,-.62,.94);far=V(.4,3.24,1.23).multiplyScalar(Math.max(1.12,2.05/aspect))}
  if(mode==='top'){focus=0;centre.set(.07,-.45,.1);far=V(.001,.007,4.1*Math.max(1.15,1.85/aspect))}
  if(mode==='hand'){centre.copy(grasp);focus=1}
  if(mode==='object')focus=1;
  const off=V(-.27,.36,.113).lerp(V(-.10,-.405,.25),rot);
  if(rot>.07&&rot<.94)off.z+=.15;
  const aim=mode==='hand'?grasp:o.clone().lerp(grasp,mode==='object'||s.done?0:.1);
  if((s.stage==='score'||s.done)&&mode==='auto')off.z+=.17;
  const target=centre.clone().lerp(aim,focus);
  // Follow a circular arc when approaching the hand. A line between opposite
  // viewing directions would cross the headset or clip into its contact box.
  off.multiplyScalar(aspectScale);
  const a=Math.atan2(far.x,far.y),b=Math.atan2(off.x,off.y);
  const yaw=a+focus*Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const radius=(1-focus)*Math.hypot(far.x,far.y)+focus*Math.hypot(off.x,off.y);
  const eye=target.clone().add(V(Math.sin(yaw)*radius,Math.cos(yaw)*radius,far.z*(1-focus)+off.z*focus));
  return {target,eye,focus,o};
}

function build(info,scene,signal,refresh,status){
  const light=new T.HemisphereLight(0xfffbf3,0xbbc4cb,1.75);
  scene.add(light);
  const sun=new T.DirectionalLight(0xfff2dc,2.45);
  sun.position.set(-.8,1.8,4.2);sun.target.position.set(-.35,-.55,.5);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-2.7,right:2.7,top:2.5,bottom:-2.5,near:.2,far:9});
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.bias=-.00014;sun.shadow.normalBias=.0018;sun.shadow.radius=2;
  scene.add(sun,sun.target);
  const rim=new T.DirectionalLight(0xc4deff,1.38);rim.position.set(-2,-2,1.8);scene.add(rim);
  floor(scene);
  const items=mountProxies(scene,info);let mark=overlay(scene,info);
  let contact=false;
  const update=()=>{items.mode(contact);refresh()};
  loadRobot(items.groups,signal).then(()=>{if(!signal.aborted){status({robot:true});update()}}).catch(()=>status({robot:false}));
  loadRoom(items.groups,info,signal,data=>{status(data);update()}).catch(()=>status({finished:true}));
  return {
    move(s,v){items.update(s,v.focus,contact);mark.paint(s,v.o,v.focus,contact)},
    change(c){contact=c;items.mode(c)},
    routes(next){mark.clean();mark=overlay(scene,next)},
    dispose(){mark.clean();disposeTree(scene);sun.shadow.dispose()}
  };
}

export function stage(canvas,signal,status,labels=[]){
  let renderer;
  try{
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true});
    if(!context)return flat(canvas,signal,status);
    renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false});
  }catch(_){return flat(canvas,signal,status)}
  canvas.dataset.engine='webgl';
  renderer.setPixelRatio(Math.min(1.7,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const cam=new T.PerspectiveCamera(35,1,.009,25);
  cam.up.set(0,0,1);cam.position.set(.6,3.5,1.7);
  const orbit=new OrbitControls(cam,canvas),scene=new T.Scene();
  scene.background=new T.Color(0xe8eceb);
  orbit.minDistance=.078;orbit.maxDistance=9;orbit.maxPolarAngle=1.56;orbit.enableDamping=false;
  let model,s,rect,points=[],manual=false,mode='auto',contact=false,changing=false;
  const redraw=()=>{
    if(!s||signal.aborted)return;
    renderer.render(scene,cam);
    labels.forEach((label,i)=>{
      const enabled=(mode==='room'||mode==='top'||mode==='auto'&&(s.stage==='start'||s.stage==='approach'))&&!manual;
      const p=points[i]?.clone().project(cam);
      label.hidden=!enabled||!p||Math.abs(p.x)>.9||Math.abs(p.y)>.82;
      if(!label.hidden){
        label.style.left=(p.x+1)*50+'%';label.style.top=(1-p.y)*50+'%';
      }
    });
  };
  const resize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(rect===w+'x'+h)return;
    rect=w+'x'+h;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
    if(s)render(s,true);
  };
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  orbit.addEventListener('start',()=>{manual=true;canvas.dataset.free='true'});
  orbit.addEventListener('change',()=>{if(!changing)redraw()});
  function render(next,snap=false){
    if(!model||signal.aborted)return;
    const old=s;s=next;canvas.dataset.step=s.step;canvas.dataset.cursor=s.index;
    const v=composition(s,mode,cam.aspect,points[1]);
    if(!manual){
      const alpha=snap||!old||Math.abs(old.step-s.step)>180?1:1-Math.exp(-Math.max(.08,Math.abs(s.step-old.step)*.018));
      changing=true;
      orbit.target.lerp(v.target,alpha);cam.position.lerp(v.eye,alpha);orbit.update();
      changing=false;
    }
    points=[v.o,points[1]];model.move(s,v);redraw();
  }
  function init(info){
    points=[null,V(...info.target)];if(model)model.routes(info);
    else model=build(info,scene,signal,()=>{if(s)render(s,true)},status);
    resize();s=null;manual=false;canvas.dataset.free='false';
    model.change(contact);
  }
  function camera(value){
    mode=value;manual=false;canvas.dataset.free='false';
    if(s)render(s,true);
  }
  function shapes(c){contact=c;model?.change(contact);if(s)render(s,true)}
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();model?.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {init,render,camera,shapes};
}


// Orthographic projections for browsers that cannot create a WebGL2 context.
// These draw the same dynamic bodies and box corners, never a recorded frame.
function flat(canvas,signal,status){
  const ctx=canvas.getContext('2d');
  canvas.dataset.engine='projection';
  let info,s;
  function hull(a){
    a.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
    function half(v){
      const h=[];
      for(const p of v){
        while(h.length>1){
          const x=h.at(-2),y=h.at(-1);
          if((y[0]-x[0])*(p[1]-x[1])>(y[1]-x[1])*(p[0]-x[0]))break;
          h.pop();
        }
        h.push(p);
      }
      h.pop();return h;
    }
    return half(a).concat(half(a.reverse()));
  }
  function draw(eye,body,x,y,r,primary){
    const proj=p=>[x(p[0]),y(p[eye])];
    const point=(p,size,c)=>{
      const [u,v]=proj(p);
      ctx.fillStyle=c;ctx.beginPath();ctx.arc(u,v,size,0,2*Math.PI);ctx.fill();
    };
    const seg=(points,c,w=1,fill='')=>{
      ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();
      for(const p of points)ctx.lineTo(...p);
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
      ctx.stroke();
    };
    function shapes(b,c,t){
      const {q,p,item}=body.get(b);
      const box=item.geoms.filter(g=>g.type===6);
      for(const g of box){
        const local=new T.Quaternion(g.q[1],g.q[2],g.q[3],g.q[0]), at=V(...g.p);
        const corners=[];
        for(let j=0;j<8;j++){
          const pt=V(...g.size.map((v,i)=>j&(1<<i)?v:-v));
          corners.push(proj(pt.applyQuaternion(local).add(at).applyQuaternion(q).add(p).toArray()));
        }
        seg(hull(corners),c,1,t);
      }
    }
    for(const item of info.groups){
      if(['shelf-worktop','desk','lower-shelves'].includes(item.name))shapes(item.b,'#8d806a91','#cbb59242');
    }
    if(eye===1){
      ctx.setLineDash([4,4]);
      for(const track of info.tracks)seg(track.map(proj),'#407186',1.2);
      ctx.setLineDash([]);
    }
    const aim=proj(info.target);
    ctx.strokeStyle='#048267';ctx.lineWidth=2;ctx.beginPath();
    if(primary)ctx.arc(...aim,.08*r,0,Math.PI*2);
    else ctx.rect(aim[0]-.08*r,aim[1]-.03*r,.16*r,.06*r);
    ctx.stroke();
    for(const item of info.groups){
      if(!item.robot)continue;
      const cur=body.get(item.b), up=body.get(item.parent),left=item.name.startsWith('left-');
      if(up)seg([proj(up.p.toArray()),proj(cur.p.toArray())],left?'#244e72':'#6f8d96',left?2.5:1.7);
      if(item.b===info.base)shapes(item.b,'#214b68','#97afbd80');
      point(cur.p.toArray(),2,left?'#153b54':'#587279');
    }
    seg([proj(body.get(info.palm).p.toArray()),proj(s.hand)],'#244e72',2.7);
    for(const jaw of info.jaws)shapes(jaw,'#b23c15','#eb703c');
    shapes(info.hp,'#2454ac','#4878da6b');
    point(s.hand,3,'#ec5b18');point(s.object,3.3,'#1458dd');
    for(const c of s.contacts)if(c.support)point(c.pos,2,'#00a571');
    ctx.fillStyle='#42555e';ctx.font='bold 10px monospace';
    ctx.fillText(primary?'XY':'XZ',12,y(primary?-.25:1.55));
  }
  function render(next){
    s=next;if(!s||!info)return;
    canvas.dataset.step=s.step;canvas.dataset.cursor=s.index;
    const dpr=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
    ctx.fillStyle='#e7edeb';ctx.fillRect(0,0,w,h);
    const split=h*.555,body=new Map();
    for(const item of info.groups){
      const i=item.index,p=i<0?item.pose:s.pose.subarray(i*7,i*7+7);
      body.set(item.b,{item,p:V(p[0],p[1],p[2]),q:new T.Quaternion(p[4],p[5],p[6],p[3])});
    }
    const scale=Math.min((w-50)/3.9,(split-70)/1.85,(h-45-split)/1.85);
    const x=v=>w*.5+v*scale,y=v=>split-6-(v+1.69)*scale,z=v=>h-40-v*scale;
    ctx.fillStyle='#abb5b4';ctx.fillRect(8,split,w-16,1);
    draw(1,body,x,y,scale,true);draw(2,body,x,z,scale,false);
  }
  const resize=new ResizeObserver(()=>render(s));resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {init(m){info=m;status({flat:true})},render,camera(){},shapes(){}};
}
