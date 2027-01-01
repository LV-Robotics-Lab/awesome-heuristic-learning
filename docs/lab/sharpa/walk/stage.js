import * as T from '../../vendor/three.module.min.js';
import {OrbitControls} from '../../vendor/OrbitControls.js';
import {lights,robot} from '../stage.js?v=walk011';

const vec=(...xyz)=>new T.Vector3(...xyz);
const text=(el,str)=>{if(el.textContent!==str)el.textContent=str};
const fixed=(v,p=2)=>Number.isFinite(v)?v.toFixed(p):'–';
const cm=v=>fixed(v*100,1);
const signed=v=>(v>=.0005?'+':'')+fixed(v,3);
const fingers=['#fcad63','#8bf0d8','#98d6ff','#c8b4ff','#ffa7ba'];

function runway(scene,origin){
  // 10 cm texture repeat with two 5 cm checks per axis, from scene.xml.
  // Lateral boundaries, COM ticks and +X arrows are visual annotations.
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const pen=tile.getContext('2d');
  pen.fillStyle='#253240';pen.fillRect(0,0,256,256);
  pen.fillStyle='#293644';pen.fillRect(0,0,128,128);pen.fillRect(128,128,128,128);
  pen.strokeStyle='#475c6e';pen.lineWidth=2;pen.strokeRect(0,0,256,256);
  const grid=new T.CanvasTexture(tile);
  grid.colorSpace=T.SRGBColorSpace;grid.wrapS=grid.wrapT=T.RepeatWrapping;
  grid.repeat.set(90,90);grid.anisotropy=4;
  const plane=new T.Mesh(new T.PlaneGeometry(9,9),new T.MeshStandardMaterial({
    map:grid,roughness:.86,metalness:.04,envMapIntensity:.14}));
  plane.position.z=-.00008;plane.receiveShadow=true;scene.add(plane);
  const strip=document.createElement('canvas');
  strip.width=8192;strip.height=512;
  const c=strip.getContext('2d');
  c.translate(1024,256);c.scale(2048,-2048);
  c.strokeStyle='#8de4cfac';c.lineWidth=.0013;c.setLineDash([.012,.01]);
  for(const y of [-.05,.05]){
    c.beginPath();c.moveTo(-.5,y);c.lineTo(3.5,y);c.stroke();
  }
  c.setLineDash([]);c.textAlign='center';c.textBaseline='middle';
  for(let i=-4;i<=34;i++){
    const x=i/10;
    c.fillStyle=i===1?'#ffe1a5':'#bfdfe4c9';
    c.fillRect(x-.0007,-.062,.0014,.012);
    c.fillRect(x-.0007,.05,.0014,.012);
    c.save();c.translate(x,-.073);c.scale(1/2048,-1/2048);
    c.font='600 25px sans-serif';c.fillText(i*10+' cm',0,0);c.restore();
    c.strokeStyle='#baded36e';c.lineWidth=.0015;
    c.beginPath();c.moveTo(x-.004,.006);c.lineTo(x+.002,0);c.lineTo(x-.004,-.006);c.stroke();
  }
  const ink=new T.CanvasTexture(strip);
  ink.colorSpace=T.SRGBColorSpace;ink.anisotropy=8;
  const line=new T.Mesh(new T.PlaneGeometry(4,.25),new T.MeshBasicMaterial({
    map:ink,transparent:true,depthWrite:false}));
  line.position.set(origin[0]+1.5,origin[1],.00002);scene.add(line);
}

export function studio(view,id,initial){
  const t=(en,cn)=>initial.zh?cn:en;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1,.003,7);
  scene.background=new T.Color(0x182632);
  scene.fog=new T.FogExp2(0x192834,.88);camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.className='robot-view';canvas.setAttribute('aria-label',t('Five fingers on a marked floor. Drag to orbit.','五指在标线地面上行走，可以拖动环视。'));
  const layer=document.createElement('canvas'),draw=layer.getContext('2d');
  layer.className='sw-overlay';layer.setAttribute('aria-hidden','true');
  const hud=document.createElement('div'),views=document.createElement('div');
  hud.className='sw-hud sw-walk-status';views.className='sw-views sw-walk-views';
  const label=document.createElement('strong'),detail=document.createElement('span');
  hud.append(label,detail);
  const meter=document.createElement('button');
  meter.type='button';meter.className='sw-loads';
  const caption=document.createElement('strong');meter.append(caption);
  const labels=[t('Thumb','拇指'),t('Index','食指'),t('Middle','中指'),t('Ring','无名指'),t('Little','小指')];
  const values=labels.map((name,i)=>{
    const strip=document.createElement('span'),n=document.createElement('b'),v=document.createElement('i');
    strip.style.setProperty('--finger',fingers[i]);n.textContent=name;
    strip.append(n,v);meter.append(strip);
    return {v,strip};
  });
  view.replaceChildren(canvas,layer,hud,views,meter);
  runway(scene,initial.walk.origin);
  const env=lights(scene,renderer);
  const key=scene.children.find(x=>x.isDirectionalLight&&x.castShadow),offset=key.position.clone();
  scene.add(key.target);
  const update=robot(scene,initial),controls=new OrbitControls(camera,canvas);
  controls.minDistance=.07;controls.maxDistance=5.2;controls.enablePan=false;
  controls.maxPolarAngle=Math.PI/2-.025;
  let current=initial,width=1,height=1,angle=0,updating=false,angles=false,manual=false;
  controls.addEventListener('start',()=>{manual=true});
  const buttons=[t('Follow','跟随'),t('Side','侧面'),t('Path','轨迹')].map((name,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;
    b.onclick=()=>{angle=i;home()};views.append(b);return b;
  });
  function focus(){
    const frame=current.walk;
    if(angle!==2)return vec(frame.com[0]+.012,frame.com[1],.074);
    const pts=frame.path;
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(let i=0;i<pts.length;i+=2){
      left=Math.min(left,pts[i]);right=Math.max(right,pts[i]);
      bottom=Math.min(bottom,pts[i+1]);top=Math.max(top,pts[i+1]);
    }
    return vec((left+right)*.5,(bottom+top)*.5,.074);
  }
  function fitPath(){
    if(angle!==2||manual)return;
    const pts=current.walk.path;
    let w=0,h=0;
    for(let i=0;i<pts.length;i+=2){
      w=Math.max(w,Math.abs(pts[i]-controls.target.x));
      h=Math.max(h,Math.abs(pts[i+1]-controls.target.y));
    }
    const f=Math.tan(camera.fov*Math.PI/360);
    const wc=Math.max(.5,1-147/width),hc=Math.max(.5,1-98/height);
    const z=Math.max(.41,(w+.126)/(camera.aspect*wc*f),(h+.085)/(hc*f));
    camera.position.copy(controls.target).add(vec(0,-.001,z));
  }
  function home(){
    updating=true;
    fit();manual=false;controls.target.copy(focus());
    scene.fog.density=angle===2?.24:.88;
    const eye=[vec(.166,-.363,.14),vec(.001,-.36,.061),vec(.001,-.003,.415)][angle];
    camera.position.copy(controls.target).add(eye);fitPath();
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===angle)));
    controls.update();updating=false;render();
  }
  function project(x,y,z){
    const p=vec(x,y,z).project(camera);
    return [(p.x+1)*width*.5,(1-p.y)*height*.5];
  }
  function annotate(s){
    // Measured COM history, in the current trial only. A pause never inserts
    // a new point. The follow camera shows the last two seconds.
    const path=s.path,first=angle===2?0:Math.max(0,path.length-402);
    draw.beginPath();
    for(let i=first;i<path.length;i+=2){
      const point=project(path[i],path[i+1],0);
      if(i===first)draw.moveTo(...point);
      else draw.lineTo(...point);
    }
    draw.lineWidth=2;draw.strokeStyle=s.y>.05?'#ff986ecc':'#edfffab5';draw.stroke();
    if(angle===2){
      draw.fillStyle='#8bf0d8';draw.beginPath();
      draw.arc(...project(path[0],path[1],0),3,0,2*Math.PI);draw.fill();
    }
    for(const c of s.contacts){
      if(c.normal<=0)continue;
      const [x,y]=project(...c.xyz),r=2+Math.min(5,Math.sqrt(c.normal)*1.65);
      const color=fingers[c.finger]??'#ff8060';
      draw.strokeStyle='#0b1d25';draw.fillStyle=color;draw.lineWidth=1.45;
      draw.beginPath();draw.arc(x,y,r,0,2*Math.PI);draw.fill();draw.stroke();
      // A short tangent points along the current slipping velocity, scaled
      // to 25 ms of motion. Zero speed gives a dot without a tangent.
      const q=project(c.xyz[0]+c.vx*.025,c.xyz[1]+c.vy*.025,c.xyz[2]);
      if(Math.hypot(q[0]-x,q[1]-y)>r+1){
        draw.strokeStyle=color;draw.lineWidth=1.7;
        draw.beginPath();draw.moveTo(x,y);draw.lineTo(...q);draw.stroke();
      }
    }
    const [x,y]=project(s.com[0],s.com[1],0);
    const r=4;
    draw.beginPath();draw.moveTo(x-r,y);draw.lineTo(x,y-r);draw.lineTo(x+r,y);
    draw.lineTo(x,y+r);draw.closePath();
    draw.fillStyle=Math.abs(s.dy)>.05?'#ff724c':'#ffffff';draw.fill();
    draw.strokeStyle='#152e39';draw.lineWidth=1.4;draw.stroke();
  }
  const result={
    review:t('Numerical pass · review due','数值达标 · 步态待复核'),
    drift:t('Drift exceeded 5 cm','最大横偏超过 5 厘米'),
    short:t('Advance below 10 cm','前进不足 10 厘米'),
    half:t('One half below 3 cm','有半程不足 3 厘米'),
    palm:t('Palm hit the floor','手掌触地'),
    warning:t('Simulator warning','仿真警告'),
    time:t('Clock error','时钟异常'),
    nonfinite:t('Nonfinite state','状态数值异常'),
    sampling:t('Measuring contacts','待测接触')
  };
  function panel(s){
    const {draft:a}=s,done=s.result!=='running'&&s.result!=='sampling';
    const ok=s.result==='review',tag=a.at;
    const dip=s.force.length&&s.force.reduce((x,y)=>x+y,0)<.1;
    const title=result[s.result]||(dip?t('Tip load < 0.1 N','指端总力低于 0.1 N'):
      initial.open?t('Clock table','按时钟查表'):t('Heading feedback','航向纠偏'));
    text(label,initial.gait+' · '+title);
    const extra=done?(s.second===null?t('Min z ','最低点 ')+fixed(s.minZ*1e3,1)+' mm':
      t('Halves ','两半程 ')+cm(s.first)+' / '+cm(s.second)+' cm'):
      s.result==='sampling'?t('After 10 ms','积分 10 毫秒后'):
      initial.open?(a.row==null?t('Time only','只读时钟'):t('Row ','行 ')+a.row):
      tag==='yaw'||tag==='self.filtered'?t('Heading ','航向 ')+signed(a['self.filtered']??a.yaw):
      a.turn!=null?t('Steer ','纠偏 ')+signed(a.turn):
      t('Base pose','基座姿态');
    const gap=s.z===undefined||done||width<365?'':'  ·  z '+fixed(s.z*1000,0)+' mm';
    text(detail,extra+gap);
    hud.dataset.phase=done?(ok?'lift':'gap'):s.y>.05||dip?'gap':'table';
    const mode=angles;
    const offset=mode&&(a.type==='d'||a.type==='d+');
    text(caption,mode?(offset?'Δ rad':'rad'):'N');
    meter.setAttribute('aria-pressed',String(angles));
    const hint=t('Switch between tip loads and one pending angle per finger. Dots mark positive ground force. The diamond and its path show the centre of mass projected onto the floor.',
      '切换指端载荷与每指一个待执行角度。圆点对应正地面力，菱形和轨迹对应质心投影。');
    meter.title=hint;
    meter.setAttribute('aria-label',hint);
    const data=mode?(a.vector??current.angles):s.force;
    values.forEach(({v,strip},i)=>{
      const value=data[i],unit=mode?1.8:6;
      text(v,fixed(value,mode?2:1));
      strip.style.setProperty('--amount',Math.min(100,100*Math.abs(value||0)/unit)+'%');
    });
  }
  meter.onclick=()=>{angles=!angles;panel(current.walk)};
  function render(){
    if(updating)return;
    renderer.render(scene,camera);draw.clearRect(0,0,width,height);annotate(current.walk);
  }
  function pose(frame){
    current=frame;update(frame);panel(frame.walk);
    const target=focus(),delta=target.clone().sub(controls.target);
    camera.position.add(delta);controls.target.copy(target);fitPath();
    key.target.position.fromArray(frame.walk.com);key.position.copy(key.target.position).add(offset);
    updating=true;controls.update();updating=false;render();
  }
  function fit(){
    const scale=height/Math.max(1,height-(width<490?75:57));
    camera.aspect=width/height;
    const fov=2*Math.atan(Math.tan(34*Math.PI/360)*scale)*180/Math.PI;
    camera.fov=Math.max(fov,2*Math.atan(.147/(.38*camera.aspect))*180/Math.PI);
    camera.setViewOffset(width,height,width<500?-13:-19,5,width,height);
    camera.updateProjectionMatrix();
  }
  function resize(){
    width=Math.max(1,view.clientWidth);height=Math.max(1,view.clientHeight);
    const ratio=Math.min(2,devicePixelRatio);
    fit();fitPath();renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
    layer.width=width*ratio;layer.height=height*ratio;draw.setTransform(ratio,0,0,ratio,0,0);
    render();
  }
  controls.addEventListener('change',render);
  const ro=new ResizeObserver(resize);ro.observe(view);
  resize();home();pose(initial);
  return {pose,home:()=>{angle=0;home()},destroy(){
    ro.disconnect();controls.dispose();
    scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.map?.dispose();obj.material?.dispose();obj.shadow?.dispose()});
    env.dispose();renderer.dispose();renderer.forceContextLoss();
    canvas.remove();layer.remove();hud.remove();views.remove();meter.remove();
  }};
}
