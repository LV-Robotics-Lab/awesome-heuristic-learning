import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(...v)=>new T.Vector3(...v);
export function lights(scene,renderer){
  const key=new T.DirectionalLight(0xfff3dd,2.15);
  key.position.set(.31,-.26,.73);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.37,right:.37,bottom:-.42,top:.42,near:.06,far:1.3});
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.00023;key.shadow.bias=-.00013;
  key.shadow.radius=2;key.shadow.camera.updateProjectionMatrix();
  const rim=new T.DirectionalLight(0xc6dfff,2.1);
  rim.position.set(-.46,.54,.38);
  scene.add(key,rim,new T.HemisphereLight(0xf6faff,0xaac1c4,1.13));
  const studio=new T.Scene();
  const wall=new T.PlaneGeometry(2.9,1.9);
  for(const [x,y,z,value] of [[2,-1.2,2,3],[-2,2,1.5,5],[1,2,0,1.6],[-1,-2,.2,.65]]){
    const box=new T.Mesh(wall,new T.MeshBasicMaterial({color:new T.Color(value,value,value)}));
    box.position.set(x,y,z);box.lookAt(0,0,0);studio.add(box);
  }
  const pm=new T.PMREMGenerator(renderer);
  const env=pm.fromScene(studio,0,.01,12,{size:128});
  pm.dispose();studio.children.forEach(x=>x.material.dispose());wall.dispose();
  scene.environment=env.texture;
  return env;
}
function surface(scene){
  const tex=document.createElement('canvas');tex.width=tex.height=512;
  const c=tex.getContext('2d');
  c.fillStyle='#33413f';c.fillRect(0,0,512,512);
  c.strokeStyle='#465554';c.lineWidth=2;
  c.fillStyle='#69807a';
  for(let i=0;i<512;i+=128){
    c.beginPath();c.moveTo(i+.5,0);c.lineTo(i+.5,512);c.moveTo(0,i+.5);c.lineTo(512,i+.5);c.stroke();
    for(let j=0;j<512;j+=128)c.fillRect(i-1,j-1,3,3);
  }
  const grid=new T.CanvasTexture(tex);
  grid.colorSpace=T.SRGBColorSpace;grid.wrapS=grid.wrapT=T.RepeatWrapping;
  grid.repeat.set(25,25);grid.anisotropy=4;
  const floor=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshStandardMaterial({
    map:grid,roughness:.86,metalness:.04,envMapIntensity:.14}));
  floor.position.z=-.00006;floor.receiveShadow=true;scene.add(floor);
}
export function robot(scene,initial){
  const meshes=new Map();
  for(const [key,{v,f}] of Object.entries(initial.meshes)){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setIndex(new T.BufferAttribute(f,1));
    geo.computeVertexNormals();meshes.set(Number(key),geo);
  }
  const objects=new Map();
  for(const shape of initial.shapes){
    const cube=shape.i===initial.cube && shape.type!==7;
    const geo=cube?new T.BoxGeometry(...shape.size.map(s=>2*s)):meshes.get(shape.mesh);
    const color=new T.Color().setRGB(...shape.color.slice(0,3),T.SRGBColorSpace);
    const pad=shape.color[0]<.4;
    const material=new T.MeshStandardMaterial({color,metalness:cube?.05:pad?.16:.38,
      roughness:cube?.37:pad?.59:.33,envMapIntensity:cube?.35:.7});
    const obj=new T.Mesh(geo,material);
    obj.castShadow=true;obj.receiveShadow=true;
    if(cube){
      const stroke=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({
        color:0xffca8c,transparent:true,opacity:.62}));
      obj.add(stroke);
    }
    scene.add(obj);objects.set(shape.i,obj);
  }
  const rot=new T.Matrix4();
  return function update({pos,rot:R}){
    for(const [i,obj] of objects){
      const j=9*i;
      obj.position.fromArray(pos,3*i);
      rot.set(R[j],R[j+1],R[j+2],0,R[j+3],R[j+4],R[j+5],0,R[j+6],R[j+7],R[j+8],0,0,0,0,1);
      obj.quaternion.setFromRotationMatrix(rot);
    }
  };
}

export function studio(view,id,initial){
  const t=(en,zh)=>initial.zh?zh:en;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.003,6);
  scene.background=new T.Color(0x182222);
  scene.fog=new T.FogExp2(0x182222,.48);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  const layer=document.createElement('canvas'),draw=layer.getContext('2d');
  layer.className='sw-overlay';layer.setAttribute('aria-hidden','true');
  const hud=document.createElement('div'),views=document.createElement('div');
  hud.className='sw-hud';views.className='sw-views';
  const status=document.createElement('strong'),extra=document.createElement('span');
  hud.append(status,extra);view.replaceChildren(canvas,layer,hud,views);
  const env=lights(scene,renderer);surface(scene);
  const update=robot(scene,initial),controls=new OrbitControls(camera,canvas);
  controls.minDistance=.09;controls.maxDistance=1.4;controls.enablePan=false;
  controls.maxPolarAngle=Math.PI/2+.12;
  let width=1,height=1,current=initial,close=false,updating=false;
  const options=[t('Overview','全景'),t('Pinch','夹持')].map((name,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;
    b.onclick=()=>{close=!!i;home()};views.append(b);return b;
  });
  function center(){
    const cube=vec().fromArray(current.pos,3*initial.cube);
    return close?cube.add(vec(-.002,0,.015)):vec(-.054,0,.196);
  }
  function home(){
    updating=true;
    scene.fog.density=close?.66:.48;
    fit();controls.target.copy(center());
    const eye=close?vec(-.202,.011,.058):vec(.576,-.354,.163);
    camera.position.copy(controls.target).add(eye);
    options.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!i===close)));
    controls.update();updating=false;render();
  }
  const project=p=>{const v=p.project(camera);return [(v.x+1)*width*.5,(1-v.y)*height*.5]};
  function guide(s){
    // A ruler is a spectator aid. Its reference height is the initial cube centre.
    if(!close){
      const point=z=>project(vec(.012,.15,(initial.originZ??.025)+z));
      const p=point(0),q=point(.2);
      if(Math.abs(p[1]-q[1])>39&&p[0]>width*.59&&q[0]<width-34){
        draw.lineWidth=1;draw.strokeStyle='#b8d4d766';
        draw.beginPath();draw.moveTo(...p);draw.lineTo(...q);draw.stroke();
        draw.textAlign='left';draw.textBaseline='middle';
        draw.font='11px ui-monospace, monospace';
        for(let i=0;i<=20;i++){
          const [x,y]=point(i*.01),big=i%10===0;
          draw.fillStyle=big?'#ebf5ed':'#b8d4d780';
          draw.fillRect(x,y,big?7:3,1);
          if(big)draw.fillText(i+(i===20?' cm':''),x+10,y+1);
        }
        const [x,y]=point(s.h);
        draw.fillStyle='#ff784c';draw.beginPath();draw.moveTo(x,y);
        draw.lineTo(x-8,y+4);draw.lineTo(x-8,y-4);draw.closePath();draw.fill();
      }
    }
    if(!s.fresh)return;
    for(const c of s.contacts){
      const [x,y]=project(vec(...c.xyz)),r=close?4.8:3;
      draw.beginPath();draw.arc(x,y,r,0,2*Math.PI);
      draw.fillStyle='#70ffd0';draw.fill();
      draw.strokeStyle='#103733';draw.lineWidth=1.3;draw.stroke();
    }
  }
  function render(){
    if(updating)return;
    renderer.render(scene,camera);draw.clearRect(0,0,width,height);guide(current.waveInfo);
  }
  function pose(frame){
    current=frame;update(frame);
    const s=frame.waveInfo;
    const airborne=!s.table&&s.fresh,n=s.contacts.length;
    const miss=airborne&&!n,done=s.status==='review';
    const label=!s.fresh?t('Updating','计算中'):done?t('At 20 cm','已抬升 20 厘米'):
      miss?t('No contact','失去接触'):airborne?t('Lifting','上提中'):
      n?t('Pinching','合拢中'):s.steps<480?t('Reaching','靠近中'):t('Closing','夹紧中');
    const tip=!s.fresh?t('Next contact check','即将更新接触'):
      miss?t('No support','无支撑'):done&&s.missing?t('Gap at ','中断于 ')+s.unloaded+' ms':
      n?n+t(n===1?' contact':' contacts',' 个接触点'):t('On table','桌面支撑');
    if(status.textContent!==label)status.textContent=label;
    if(extra.textContent!==tip)extra.textContent=tip;
    hud.dataset.phase=miss||done&&s.missing?'gap':airborne?'lift':'table';
    if(frame.checkpoint&&frame.reset){close=true;home();return}
    if(close){
      const delta=center().sub(controls.target);
      camera.position.add(delta);controls.target.add(delta);
      updating=true;controls.update();updating=false;
    }
    render();
  }
  function fit(){
    const margin=close?0:width<560?48:0;
    const scale=height/Math.max(1,height-margin);
    const base=close?40:42;
    const fov=2*Math.atan(Math.tan(base*Math.PI/360)*scale)*180/Math.PI;
    camera.aspect=width/height;
    camera.fov=Math.max(fov,2*Math.atan(.27/Math.max(.04,.68*camera.aspect))*180/Math.PI);
    camera.setViewOffset(width,height,0,margin*.39,width,height);
    camera.updateProjectionMatrix();
  }
  function resize(){
    const ratio=Math.min(2,devicePixelRatio);
    width=Math.max(1,view.clientWidth);height=Math.max(1,view.clientHeight);
    fit();
    renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
    layer.width=width*ratio;layer.height=height*ratio;draw.setTransform(ratio,0,0,ratio,0,0);
    render();
  }
  controls.addEventListener('change',render);
  const ro=new ResizeObserver(resize);ro.observe(view);
  update(initial);home();resize();
  return {pose,home:()=>{close=false;home()},destroy(){
    ro.disconnect();controls.dispose();
    scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.map?.dispose();obj.material?.dispose();obj.shadow?.dispose()});
    env.dispose();renderer.dispose();renderer.forceContextLoss();
    canvas.remove();hud.remove();views.remove();layer.remove();
  }};
}
