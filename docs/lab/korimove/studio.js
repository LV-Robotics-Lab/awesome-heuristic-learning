import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(...v)=>new T.Vector3(...v);
const colors={shell:0xffeed6,carbon:0x263541,steel:0x819397,seal:0x13232d,
  coral:0xff642d,aqua:0x36d4bd,moss:0x3d626e};
function material(color,roughness=.43,metalness=.12){
  return new T.MeshStandardMaterial({color,roughness,metalness});
}
function part(parent,geometry,mat){
  const m=new T.Mesh(geometry,mat);
  parent.add(m);m.castShadow=true;m.receiveShadow=true;
  return m;
}
// The input coordinates belong to geom_xpos and geom_xmat. The following
// sleeves and markings use those same frames and add no simulation bodies.
function artwork(s,dog,mats){
  const root=new T.Group(),[r,h,z]=s.size;
  root.name=s.name||s.body;
  root.matrixAutoUpdate=false;
  const sleeve=(at,width,color,thick=1.012)=>{
    const geo=new T.CylinderGeometry(r*thick,r*thick,width,36);
    geo.rotateX(Math.PI/2);
    const m=part(root,geo,mats[color]);
    m.position.z=at;
    return m;
  };
  if(s.type===3){
    const mid=s.body==='mid',head=s.body==='torso',front=s.body.includes('front');
    const hip=s.name.startsWith('thigh'),shin=s.name.startsWith('shin');
    const tint=dog?(hip?'shell':shin?'steel':'carbon'):head?'coral':mid?'shell':'aqua';
    const geo=new T.CapsuleGeometry(r,2*h,10,32);
    geo.rotateX(Math.PI/2);
    part(root,geo,mats[tint]);
    if(dog){
      sleeve(-.77*h,.034,'carbon',1.018);
      sleeve(.72*h,.022,front?'coral':'aqua',1.018);
      if(hip||shin)sleeve(-.54*h,.01,'steel');
    }else{
      for(const sign of [-1,1]){
        sleeve(sign*.82*h,.078,'carbon',1.024);
        sleeve(sign*.704*h,.014,'steel');
      }
      if(head){
        for(let j=0;j<3;j++)sleeve(-.21+j*.06,.025,'shell');
      }else if(mid){
        sleeve(0,.12,'moss');sleeve(0,.036,'shell',1.016);
      }
    }
  }else if(s.type===4){
    const ellipsoid=new T.SphereGeometry(1,48,28);
    ellipsoid.scale(r,h,z);
    part(root,ellipsoid,mats.shell);
    // Equatorial gasket and a dorsal paint stripe on the source ellipsoid.
    for(const [lat,arc,tint] of [[1.47,.19,'carbon'],[1.39,.056,'coral']]){
      const g=new T.SphereGeometry(1,64,4,0,Math.PI*2,lat,arc);
      g.rotateX(Math.PI/2);g.scale(1.005*r,1.005*h,1.005*z);
      part(root,g,mats[tint]);
    }
    const inset=new T.SphereGeometry(1,48,10,0,Math.PI*2,0,.47);
    inset.rotateX(Math.PI/2);inset.scale(1.006*r,1.006*h,1.006*z);
    part(root,inset,mats.moss);
  }else if(s.type===5){
    sleeve(0,h*2,'carbon',1);
    for(const sign of [-1,1]){
      sleeve(sign*.875*h,.02,'coral');
      sleeve(sign*h,.002,'aqua',.72);
    }
  }else if(s.type===2){
    part(root,new T.SphereGeometry(r,32,20),s.name.includes('front')?mats.coral:mats.aqua);
  }else throw Error('Unknown locomotion geometry '+s.type);
  return root;
}

function surface(dog){
  const texture=document.createElement('canvas'),n=1024;
  texture.width=texture.height=n;
  const g=texture.getContext('2d');
  g.fillStyle=dog?'#283b41':'#11404c';g.fillRect(0,0,n,n);
  // Static metre markings anchored in world space. No synthetic wake.
  function stroke(color,width){
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  const d=n/4;
  if(!dog){
    for(let i=0;i<38;i++){
      g.beginPath();
      for(let j=0;j<=256;j++){
        const x=j/256;
        const y=(i+.5)*n/38+Math.sin(4*Math.PI*x+i*.48)*6+Math.sin(12*Math.PI*x+i*.4)*2;
        g.lineTo(x*n,y);
      }
      stroke('#56888b2b',1.3);
    }
  }
  for(let i=0;i<=16;i++){
    const k=i*n/16;
    g.beginPath();g.moveTo(k,0);g.lineTo(k,n);g.moveTo(0,k);g.lineTo(n,k);
    stroke(i%4===0?(dog?'#71898677':'#72aaa982'):'#64888735',i%4===0?2.4:1.25);
  }
  for(let x=0;x<=n;x+=d)for(let y=0;y<=n;y+=d){
    g.beginPath();g.moveTo(x-10,y);g.lineTo(x+10,y);g.moveTo(x,y-10);g.lineTo(x,y+10);
    stroke('#add8caaa',3);
  }
  const map=new T.CanvasTexture(texture);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(50,50);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({map,roughness:.97}));
  mesh.position.z=dog?0:-.1;
  mesh.receiveShadow=true;
  return mesh;
}

function overlay(view,settings){
  const {dog,zh,mode}=settings;
  const t=(en,cn)=>zh?cn:en;
  const box=document.createElement('div'),style=document.createElement('style');
  style.textContent=
    '.km-status{position:absolute;left:13px;top:12px;pointer-events:none;font:12px/1.2 var(--mono);display:flex;gap:7px;align-items:center;padding:6px 8px;background:#101b20cf;border-radius:6px;color:#bcd7d4}'+
    '.km-status b{color:#fff;font:550 12px/1.1 var(--sans,system-ui)}.km-status em{font-style:normal;font-size:10px;color:#a4bbb8}'+
    '.km-status.jam b{color:#ff9e75}.km-status.jam{background:#40291fef}'+
    '.km-bars{display:flex;align-items:center;height:20px;gap:2px}.km-bars i{width:4px;height:20px;background:#ffffff1e;position:relative;border-radius:2px}'+
    '.km-bars i:nth-child(3n+4){margin-left:3px}.km-bars i:before{content:"";position:absolute;inset:9.5px 0 auto;height:1px;background:#a3bcb4}'+
    '.km-bars i:after{content:"";position:absolute;left:0;right:0;top:var(--top);height:var(--height);background:var(--fill);border-radius:2px}'+
    '@container stage (max-width:470px){.km-status{top:8px;left:9px;gap:6px;font-size:11px}.km-status em{display:none}}'+
    '@container stage (max-width:370px){.km-status{top:39px;padding:4px 6px}.km-bars i{width:3px}}';
  box.className='km-status';
  box.innerHTML='<b></b><span></span><em></em><div class="km-bars">'+
    '<i></i>'.repeat(dog?12:2)+'</div>';
  const [phase,sensor,commands,bars]=box.children;
  const labels={settle:t('Settle','静置'),trot:t('Trot','小跑'),roll:t('Roll','翻身'),
    steer:t('Steer','转向'),blind:t('No heading','屏蔽朝向'),pulse:t('Clock','时钟')};
  view.append(style,box);
  return {update(m){
    const jam=m.pending?m.step>=500&&m.step<540:m.jam;
    box.classList.toggle('jam',dog&&jam);
    phase.textContent=dog?(jam?t('Override','干扰'):labels[m.phase]||t('Drop','抛落')):labels[mode];
    sensor.textContent=dog?t('up ','直立 ')+m.up.toFixed(2):'Δy '+m.stats.dy.toFixed(2)+' m';
    commands.textContent=m.pending?t('NEXT','待执行'):t('CTRL','指令');
    const cmd=m.pending||m.applied;
    for(let i=0;i<cmd.length;i++){
      const h=cmd[i]/(dog&&i%3===1?1.1:1)*10,slot=bars.children[i].style;
      slot.setProperty('--top',(10-Math.max(0,h))+'px');
      slot.setProperty('--height',Math.abs(h)+'px');
      slot.setProperty('--fill',h>=0?'#ff8a5c':'#68dfce');
    }
  },destroy(){box.remove();style.remove()}};
}

export function studio(view,id,initial){
  const {dog}=initial.camera;
  const scene=new T.Scene();
  scene.background=new T.Color(dog?0x14272e:0x0d2d36);
  scene.fog=new T.FogExp2(scene.background,dog?.108:.065);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const hud=overlay(view,initial.camera);
  const camera=new T.PerspectiveCamera(34,1,.04,85);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.maxPolarAngle=Math.PI*.483;
  const sun=new T.DirectionalLight(0xfff2db,2.12);
  sun.castShadow=true;
  const area=dog?2:3.5;
  Object.assign(sun.shadow.camera,{left:-area,right:area,bottom:-area,top:area,near:.1,far:14});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00032;sun.shadow.normalBias=.011;sun.shadow.radius=2;
  scene.add(sun,sun.target,new T.HemisphereLight(0xfff9ef,0x97bec9,1.51));
  const rim=new T.DirectionalLight(0xa6e8ff,1.1);
  rim.position.set(2,4,2.2);scene.add(rim);
  const mats=Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,material(c,k==='steel'?.28:.43,k==='steel'?.55:.13)]));
  const bodies=initial.shapes.map(s=>{
    const obj=artwork(s,dog,mats);scene.add(obj);
    return [s.i,obj];
  });
  if(bodies.length!==(dog?19:3))throw Error('Missing simulator geometry');
  const floor=surface(dog);
  scene.add(floor);
  const route=new T.BufferGeometry();
  route.setAttribute('position',new T.BufferAttribute(new Float32Array(91*3),3));
  const path=new T.Line(route,new T.LineBasicMaterial({color:0xffc694,transparent:true,opacity:.89}));
  path.frustumCulled=false;scene.add(path);
  const lane=dog?null:new T.Line(new T.BufferGeometry().setFromPoints([vec(-40,0,0),vec(40,0,0)]),
    new T.LineDashedMaterial({color:0xb9e3de,dashSize:.23,gapSize:.13,opacity:.72,transparent:true}));
  if(lane){lane.computeLineDistances();scene.add(lane)}
  const eye=dog?vec(1.06,-2.99,1.64):vec(.39,-2.37,4.09);
  const offset=vec(0,0,0),center=vec(0,0,0);
  let frame=initial,scale=1,moved=false;
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('change',render);
  function home(){
    camera.position.copy(eye).multiplyScalar(scale).add(center);
    controls.target.copy(center);
    controls.update();render();
  }
  function pose(state){
    frame=state;
    const {pos,rot,xy,motion}=state;
    for(const [i,obj] of bodies){
      const p=i*3,r=i*9;
      obj.matrix.set(
        rot[r],rot[r+1],rot[r+2],pos[p],
        rot[r+3],rot[r+4],rot[r+5],pos[p+1],
        rot[r+6],rot[r+7],rot[r+8],pos[p+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
    }
    if(lane&&(!moved||state.reset))lane.position.set(0,xy[1]-motion.stats.dy,-.098);
    const attribute=route.attributes.position;
    motion.trail.forEach(([x,y],i)=>attribute.setXYZ(i,x,y,floor.position.z+.005));
    attribute.setXYZ(motion.trail.length,xy[0],xy[1],floor.position.z+.005);
    route.setDrawRange(0,motion.trail.length+1);attribute.needsUpdate=true;
    center.set(xy[0],xy[1],dog?.31+.42*pos[11]:0);
    if(!dog){
      // Keep folded configurations in view. The dashed line stays on the
      // original heading even as the camera follows the swimmer.
      center.x=.5*xy[0]+(pos[3]+pos[6]+pos[9])/6;
      center.y=.5*xy[1]+(pos[4]+pos[7]+pos[10])/6;
    }
    sun.position.copy(center).add(offset.set(-2.6,-3.2,5.8));
    sun.target.position.copy(center);
    camera.position.add(offset.copy(center).sub(controls.target));
    controls.target.copy(center);
    hud.update(motion);
    canvas.dataset.step=motion.step;
    if(!moved){moved=true;home()}else{camera.lookAt(center);render()}
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    const s=Math.max(1,(dog?1.32:1.45)/camera.aspect);
    if(moved)camera.position.sub(controls.target).multiplyScalar(s/scale).add(controls.target);
    scale=s;
    controls.minDistance=eye.length()*.38*scale;controls.maxDistance=eye.length()*2.6*scale;
    pose(frame);
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();
  return {pose,home,destroy(){
    observer.disconnect();controls.dispose();
    scene.traverse(o=>{
      o.shadow?.dispose();o.geometry?.dispose();
      o.material?.map?.dispose();o.material?.dispose();
    });
    renderer.dispose();renderer.forceContextLoss();canvas.remove();hud.destroy();
  }};
}
