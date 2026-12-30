import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {verified} from '../upstream.js';

const palette=['#fffdf0','#ff513a','#ffc339'];
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clip(x,0,1);return x*x*(3-2*x)};
const pos=(pose,i)=>new T.Vector3().fromArray(pose.xyz,i*3);
function rotation(target,a,i=0){target.set(a[i+1],a[i+2],a[i+3],a[i])}
const sphere=new T.SphereGeometry(1,36,24);
const box=new T.BoxGeometry(2,2,2);
const cylinder=new T.CylinderGeometry(1,1,2,40).rotateX(Math.PI/2);
const geometry={2:sphere,5:cylinder,6:box};

// Same Apache-2.0 Panda display meshes as the gallery's throwing experiment.
// Mesh coordinates are link-local, multiplied by 65536 before quantization.
async function panda(signal){
  const res=await fetch(new URL('../throw/panda.bin',import.meta.url),{signal});
  if(!res.ok)throw Error('Panda '+res.status);
  const data=await verified(await res.arrayBuffer(),'b0235badd00f36dc7253e599d7f4f15fb9c91794cb690e8311ef9ad8f5c90ce5');
  const buf=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view=new DataView(buf),n=view.getUint16(0,true);
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,2,n)));
  const finishes={white:0xf5f5f0,off_white:0xd4d8db,black:0x27292e,light_blue:0x325fdf,green:0x56ca92};
  const rig={},materials={};
  let offset=2+n+(n&1);
  for(const [key,count,indices] of header.parts){
    const [name,color]=key.split(':');
    const part=rig[name]??=new T.Group();
    const g=new T.BufferGeometry();
    const xyz=Float32Array.from(new Int16Array(buf,offset,3*count),x=>x/65536);
    offset+=6*count;
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.BufferAttribute(new Int16Array(buf,offset,3*count),3,true));
    offset+=6*count;
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf,offset,indices),1));
    offset+=2*indices;
    if(header.ao){
      const rgb=new Uint8Array(3*count);
      for(let k=0;k<count;k++)rgb.fill(view.getUint8(offset+k),3*k,3*k+3);
      offset+=count+(count&1);
      g.setAttribute('color',new T.BufferAttribute(rgb,3,true));
    }
    const material=materials[color]??=new T.MeshStandardMaterial({
      color:finishes[color],vertexColors:header.ao,roughness:color==='black'?.6:.35,metalness:.12
    });
    const obj=new T.Mesh(g,material);
    obj.castShadow=obj.receiveShadow=true;
    part.add(obj);
  }
  rig.left_finger=rig.finger;rig.right_finger=rig.finger.clone();
  delete rig.finger;
  return rig;
}

function disposeTree(group){
  const geometries=new Set(),materials=new Set();
  group.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material)});
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
}

function build(renderer,canvas,rig,repaint,manual){
  const world=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.015,15);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.35;orbit.maxDistance=5;
  orbit.minPolarAngle=.06;orbit.maxPolarAngle=Math.PI*.485;
  orbit.enableDamping=false;
  let adjusting=false;
  orbit.addEventListener('start',()=>{if(!adjusting)manual()});
  orbit.addEventListener('change',()=>{if(!adjusting)repaint()});
  world.background=new T.Color(0xd2dadd);
  const sky=new T.HemisphereLight(0xfffdf8,0xc1d1df,1.7);
  sky.position.set(0,0,1);world.add(sky);
  const sun=new T.DirectionalLight(0xfff7e6,2.05);
  sun.position.set(-.7,-.7,2.4);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{near:.12,far:5,left:-1.2,right:1.2,bottom:-1.2,top:1.2});
  sun.shadow.mapSize.set(768,768);sun.shadow.bias=-.0002;sun.shadow.normalBias=.0008;
  world.add(sun);
  const fill=new T.DirectionalLight(0xc8e8fc,.83);
  fill.position.set(1.1,.5,1.2);world.add(fill);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const materialByKey=new Map(),cache=new Map();
  let stage,parts=[],balls=[];
  function mesh(g){
    const [x,y,z]=g.size,shape=geometry[g.type];
    if(!shape||g.rgba[3]===0)return null;
    const orb=g.name.startsWith('orb'),metal=g.name==='pedestal',ground=g.name==='workbench';
    const key=g.rgba.join()+[orb,metal,ground].join();
    let paint=materialByKey.get(key);
    if(!paint){
      const rgb=ground?new T.Color(0xb9c6cc):new T.Color().setRGB(g.rgba[0],g.rgba[1],g.rgba[2],T.SRGBColorSpace);
      paint=new T.MeshStandardMaterial({color:rgb,roughness:orb?.2:metal?.36:.76,metalness:metal?.43:.025});
      materialByKey.set(key,paint);
    }
    const o=new T.Mesh(shape,paint);
    if(g.type===2)o.scale.setScalar(x);
    else if(g.type===5)o.scale.set(x,x,y);
    else o.scale.set(x,y,z);
    o.position.fromArray(g.pos);rotation(o.quaternion,g.quat);
    o.castShadow=!ground;o.receiveShadow=true;
    o.name=g.name;
    return o;
  }
  function layout(scene){
    if(stage)world.remove(stage);
    const count=scene.bodies.length;
    if(!cache.has(count)){
      const root=new T.Group();
      const nodes=scene.bodies.map(name=>{
        const node=new T.Group();node.name=name;root.add(node);
        if(rig[name])node.add(rig[name].clone());
        return node;
      });
      for(const g of scene.items){const o=mesh(g);if(o)nodes[g.body].add(o)}
      cache.set(count,{root,nodes});
    }
    const hit=cache.get(count);
    stage=hit.root;parts=hit.nodes;
    balls=parts.filter(g=>/^ball\d+$/.test(g.name));world.add(stage);
  }
  function frame(pose,mode,w,h,frameState){
    if(w<=0||h<=0||!pose)return;
    for(let i=0;i<parts.length;i++){
      parts[i].position.fromArray(pose.xyz,3*i);rotation(parts[i].quaternion,pose.quat,4*i);
    }
    const aspect=w/h;
    if(aspect!==camera.aspect||w!==canvas._w||h!==canvas._h){
      canvas._w=w;canvas._h=h;
      renderer.setPixelRatio(Math.min(1.75,devicePixelRatio||1));
      renderer.setSize(w,h,false);
      camera.aspect=aspect;camera.updateProjectionMatrix();
    }
    if(mode!=='orbit'||camera.position.lengthSq()===0){
      const t=pose.time,hit=frameState.hit??3.9;
      const eye=new T.Vector3(.315,-1.91,1.16);
      const target=new T.Vector3(-.039,.090,.250);
      let widthFit=1.025;
      if(mode==='top'){
        eye.set(0,-.001,1.56);target.set(0,.045,.03);widthFit=1.30;
      }else if(mode==='follow'){
        const red=frameState.contacts?.some(([a,b])=>a==='orb1'||b==='orb1');
        const move=red?balls[1]:balls[0];
        target.copy(move.position);target.z=.025;
        eye.set(.08,-.63,.57);widthFit=1.23;
      }else if(mode==='auto'){
        // Use only the measured positions and the planner's impact estimate.
        const close=smooth((t-hit+1.95)/1.6)*(1-smooth((t-hit+.12)/.82));
        const away=smooth((t-hit+.12)/.82);
        const settle=smooth((t-7.1)/2.1),lower=smooth((t-.20)/1.75);
        widthFit+=.315*Math.max(close,away);
        const wideEye=new T.Vector3(.34,-1.69,1.31),wideTarget=new T.Vector3(-.048,.092,.182);
        eye.lerp(wideEye,lower);target.lerp(wideTarget,lower);
        const focus=balls[0].position.clone().multiplyScalar(.66);focus.z=.055;
        eye.lerp(new T.Vector3(.15,-.97,.80),close);
        target.lerp(focus,close);
        eye.lerp(new T.Vector3(0,-.88,1.32),away);
        target.lerp(new T.Vector3(0,.012,.02),away);
        eye.lerp(wideEye,settle);target.lerp(wideTarget,settle);
        widthFit-=.315*settle;
      }
      eye.multiplyScalar(Math.max(1,widthFit/aspect));
      adjusting=true;
      orbit.target.copy(target);camera.position.copy(target).add(eye);
      orbit.update();adjusting=false;
    }
    renderer.render(world,camera);
    return camera;
  }
  return {layout,frame,close(){
    orbit.dispose();sun.shadow.dispose();
    for(const s of cache.values())disposeTree(s.root);
    for(const group of Object.values(rig))disposeTree(group);
    renderer.dispose();
  }};
}

function ray(g,x,y,dx,dy,alpha=1){
  const m=Math.hypot(dx,dy);if(!m)return;
  const ratio=Math.min(170,54*m)/m;
  const u=x+dx*ratio,v=y+dy*ratio,angle=Math.atan2(dy,dx);
  g.save();
  g.strokeStyle='#fff4b4';g.fillStyle='#fff4b4';g.globalAlpha=alpha;
  g.lineWidth=alpha<1?2.5:4;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  g.translate(u,v);g.rotate(angle);g.beginPath();g.moveTo(0,0);g.lineTo(-11,5);g.lineTo(-11,-5);g.fill();g.restore();
}
function circle(g,x,y,r,color,fill=false){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);
  if(fill){g.fillStyle=color;g.fill()}else{g.strokeStyle=color;g.stroke()}
}
function sensor(g,image,state,e,raw){
  g.drawImage(image,0,0);
  if(raw||!e)return;
  if(state.centers){
    g.lineWidth=2.5;
    state.centers.forEach(([x,y],i)=>circle(g,x/2,y/2,18,palette[Math.min(i,2)]));
    const [x,y]=state.centers[0];
    if(e.options)e.options.forEach(([s,u,v],i)=>ray(g,x/2,y/2,u,v,i===0?1:.36));
    if(state.velocity)ray(g,x/2,y/2,...state.velocity);
  }else if(state.pixels){
    for(const [x,y] of state.pixels){
      g.strokeStyle='#fffde8';g.lineWidth=2;g.strokeRect(x-16,y-16,32,32);
      g.fillStyle='#fffde8';g.fillRect(x-2,y-2,4,4);
    }
  }
}

// If WebGL is unavailable, a top projection still follows actual MuJoCo poses.
function overhead(g,scene,pose,e){
  g.fillStyle='#b6c5cd';g.fillRect(-300,-500,1600,1500);
  g.save();g.translate(500,250);g.scale(833.3333333,-833.3333333);
  const highest=o=>o.pos[2]+(o.type===5?o.size[1]:o.size[2]);
  for(const o of scene.items.slice().sort((a,b)=>highest(a)-highest(b))){
    if(o.body||o.name==='workbench'||!o.rgba[3])continue;
    const [x,y]=o.pos,[a,b]=o.size;
    g.fillStyle='rgb('+o.rgba.slice(0,3).map(v=>Math.round(v*255)).join(',')+')';
    if(o.type===5)circle(g,x,y,a,g.fillStyle,true);else g.fillRect(x-a,y-b,2*a,2*b);
  }
  const names=scene.bodies,index=name=>names.indexOf(name);
  for(let i=0;i<names.length;i++){
    const p=pos(pose,i);
    if(!names[i].startsWith('ball')||p.z<-.012)continue;
    const id=+names[i].slice(4),color=palette[Math.min(2,id)];
    circle(g,p.x+.002,p.y-.003,.016,'#092d2888',true);
    circle(g,p.x,p.y,.015,color,true);
    circle(g,p.x-.004,p.y+.005,.004,'#fff7e8b8',true);
    if(e?.contacts?.some(([a,b,s])=>Math.abs(s-pose.time)<1e-5&&[a,b].includes('orb'+id))){
      g.lineWidth=.0025;circle(g,p.x,p.y,.022,color);
    }
  }
  g.lineCap='round';
  const chain=['link0','link1','link2','link3','link4','link5','link6','link7','hand','cue'];
  let prev;
  for(const name of chain){
    const p=pos(pose,index(name));
    if(prev){
      g.lineWidth=.045;g.strokeStyle='#edf0ee';g.beginPath();g.moveTo(prev.x,prev.y);g.lineTo(p.x,p.y);g.stroke();
      circle(g,p.x,p.y,.026,'#2b3438',true);
    }
    prev=p;
  }
  const q=new T.Quaternion();rotation(q,pose.quat,4*index('cue'));
  const tip=new T.Vector3(.182,0,0).applyQuaternion(q).add(prev);
  g.lineWidth=.011;g.strokeStyle='#f5ae53';g.beginPath();g.moveTo(prev.x,prev.y);g.lineTo(tip.x,tip.y);g.stroke();
  g.restore();
}

export function viewer(root,t,signal,onOrbit){
  const canvas=root.querySelector('.bill-gl'),ink=root.querySelector('.bill-layer');
  const note=root.querySelector('.bill-view-label');
  const overlay=ink.getContext('2d'),image=document.createElement('canvas');
  image.width=1000;image.height=500;
  let mode='auto',sim,last,ready=false,renderer,stage;
  const panel=canvas.parentElement;
  function redraw(){
    if(!last||!sim||signal.aborted)return;
    const {pose,state,e,trail}=last;
    const w=panel.clientWidth,h=panel.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    const raw=mode==='rgb';
    const observe=raw||(mode==='auto'&&e&&['components','centers','direct','bank','combo','kick','velocity'].includes(e.kind));
    const flat=observe||!ready;
    canvas.hidden=flat;ink.hidden=false;
    ink.style.pointerEvents=flat?'auto':'none';
    ink.width=Math.round(w*dpr);ink.height=Math.round(h*dpr);
    overlay.setTransform(dpr,0,0,dpr,0,0);
    if(flat){
      overlay.fillStyle=observe?'#11211e':'#b6c5cd';overlay.fillRect(0,0,w,h);
      let scale=Math.min(w/1000,(h-16)/500),center=h/2;
      if(!observe){
        // Keep the folded arm and the cue in view even before the approach.
        const index=sim.scene.bodies.indexOf('cue');
        const q=new T.Quaternion();rotation(q,pose.quat,index*4);
        const end=new T.Vector3(.182,0,0).applyQuaternion(q).add(pos(pose,index));
        let top=Math.max(.55,end.y+.025);
        for(let i=1;i<pose.xyz.length;i+=3)top=Math.max(top,pose.xyz[i]+.045);
        const metersToPixels=Math.max(1,Math.min((w-12)/1.33,(h-66)/(top+.365)));
        scale=metersToPixels*.0012;
        center=(h-23)/2+(top-.365)*metersToPixels/2;
      }
      overlay.translate(w/2,center);overlay.scale(scale,scale);overlay.translate(-500,-250);
      if(observe)sensor(overlay,image,state,e,raw);
      else overhead(overlay,sim.scene,pose,e);
      note.textContent=observe?(raw?t('Initial RGB · 1000 × 500','初始 RGB · 1000 × 500'):t('Policy input · 1000 × 500','程序输入 · 1000 × 500')):
        t('MuJoCo · overhead','MuJoCo · 俯视');
      return;
    }
    const camera=stage.frame(pose,mode,w,h,state);
    note.textContent=mode==='orbit'?t('Orbit','自由视角'):t('MuJoCo · 3D','MuJoCo · 三维');
    if(!camera||!trail?.length)return;
    // Short traces connect only consecutive simulated samples, never a skip.
    const project=(a,i)=>{
      const v=pos(a,i);v.z+=.002;v.project(camera);
      return [w*(v.x+1)/2,h*(1-v.y)/2];
    };
    overlay.lineWidth=1.6;overlay.lineCap='round';
    sim.scene.bodies.forEach((name,i)=>{
      if(!name.startsWith('ball'))return;
      let prev;
      for(const frame of trail){
        if(prev&&frame.steps-prev.steps<200&&frame.xyz[3*i+2]>-.01&&pos(frame,i).distanceTo(pos(prev,i))>.0001){
          const [x,y]=project(prev,i),[u,v]=project(frame,i);
          overlay.globalAlpha=.50*(1-(pose.time-frame.time)/.75);
          overlay.strokeStyle=palette[Math.min(2,+name.slice(4))];
          overlay.beginPath();overlay.moveTo(x,y);overlay.lineTo(u,v);overlay.stroke();
        }
        prev=frame;
      }
    });
    overlay.globalAlpha=1;
    if(e?.id==='contact'||e?.id==='drop'){
      // Mark only balls at the current event, using measured rigid-body poses.
      const ids=new Set();
      for(const [a,b,s] of e.contacts){
        if(Math.abs(s-pose.time)<1e-5)for(const key of [a,b])if(/^orb[0-9]+$/.test(key))ids.add(+key.slice(3));
      }
      for(const [id,s] of Object.entries(e.dropped))if(Math.abs(s-pose.time)<1e-5)ids.add(+id);
      for(const id of ids){
        const index=sim.scene.bodies.indexOf('ball'+id);
        if(index<0)continue;
        const [x,y]=project(pose,index);
        const radius=.015*h/(2*Math.tan(camera.fov*Math.PI/360)*camera.position.distanceTo(pos(pose,index)));
        overlay.lineWidth=2;overlay.strokeStyle='rgba(18,34,36,.65)';
        circle(overlay,x,y,radius+4,'#0e2129aa');
        overlay.lineWidth=1.45;circle(overlay,x,y,radius+3,palette[Math.min(id,2)]);
      }
    }
  }
  try{
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
    if(gl){
      renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
      panda(signal).then(rig=>{
        if(signal.aborted)return;
        stage=build(renderer,canvas,rig,redraw,()=>{mode='orbit';onOrbit()});
        ready=true;
        if(sim)stage.layout(sim.scene);
        redraw();
      }).catch(err=>{if(!signal.aborted)console.warn('Panda display',err.message)});
    }
  }catch(err){console.warn('Overhead projection',err.message)}
  const resize=new ResizeObserver(redraw);resize.observe(panel);
  signal.addEventListener('abort',()=>{
    resize.disconnect();
    if(stage)stage.close();else renderer?.dispose();
  },{once:true});
  return {
    start(packet){
      sim=packet;
      const pixels=new ImageData(1000,500),a=pixels.data;
      for(let k=0,j=0;k<packet.rgb.length;k+=3,j+=4){
        a[j]=packet.rgb[k];a[j+1]=packet.rgb[k+1];a[j+2]=packet.rgb[k+2];a[j+3]=255;
      }
      image.getContext('2d').putImageData(pixels,0,0);
      if(ready)stage.layout(sim.scene);
      last={pose:packet.pose,state:{}};redraw();
    },
    show(e,state,trail){
      if(!sim)return;
      last={pose:state.pose||sim.pose,state,e,trail};redraw();
    },
    set(value){mode=value;redraw()}
  };
}
