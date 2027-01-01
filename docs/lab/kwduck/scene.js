// Pollen Robotics MicroDuck. The original 39 meshes are loaded at runtime.
// Rendered adaptation with new light, floor materials and contact markers
// under CC BY-NC-SA 4.0. https://creativecommons.org/licenses/by-nc-sa/4.0/
// https://github.com/pollen-robotics/microduck_rl
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function mesh(parent,geometry,material,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}

function surface(kind){
  const c=document.createElement('canvas');c.width=768;c.height=512;
  const g=c.getContext('2d');
  let seed=3;
  const jitter=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  if(kind==='wood'){
    for(let row=0;row<4;row++){
      const y=row*128;
      const h=g.createLinearGradient(0,y,0,y+128);
      h.addColorStop(0,['#bc8b62','#d3a474','#d4ab83','#c99b6d'][row]);h.addColorStop(1,'#ce9f70');
      g.fillStyle=h;g.fillRect(0,y,768,128);
      for(let i=0;i<122;i++){
        const sy=y+3+jitter()*119,dist=jitter()*8;
        g.strokeStyle=jitter()>.52?'#5c331317':'#ffe5c429';
        g.lineWidth=.4+jitter()*1.7;g.beginPath();
        g.moveTo(0,sy);
        g.bezierCurveTo(174,sy+dist,500+jitter()*215,sy-dist,768,sy);g.stroke();
      }
      g.fillStyle='#42261550';g.fillRect(0,y,768,1.1);g.fillRect([513,199,602,325][row],y,1.4,128);
      g.fillStyle='#f7e0cc45';g.fillRect(0,y+2,768,1.1);
    }
  }else{
    g.fillStyle='#2f6571';g.fillRect(0,0,768,512);
    for(let j=0;j<512;j+=4){
      g.fillStyle='#bdebe716';g.fillRect(0,j,768,.95);
      g.fillStyle='#122a3045';g.fillRect(0,j+1,768,.8);
    }
    for(let i=0;i<12000;i++){
      g.fillStyle=i%2?'#c6f3e811':'#0d25170f';g.fillRect(jitter()*768,jitter()*512,2.1,1.15);
    }
  }
  const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;
  tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4;
  tx.repeat.set(...(kind==='wood'?[9,12]:[5,2.75]));return tx;
}

function soft(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d'),r=g.createRadialGradient(48,48,0,48,48,48);
  r.addColorStop(0,'#071312cf');r.addColorStop(.42,'#0811118c');r.addColorStop(1,'#08111100');
  g.fillStyle=r;g.fillRect(0,0,96,96);return new T.CanvasTexture(c);
}

function floor(scene){
  const wood=new T.MeshLambertMaterial({color:0xf6e2cf,map:surface('wood')});
  const rubber=new T.MeshLambertMaterial({color:0xffffff,map:surface('mat')});
  mesh(scene,new T.PlaneGeometry(6,6),wood,0,0,-.005);
  const edge=new T.MeshLambertMaterial({color:0x20444e});
  mesh(scene,new T.BoxGeometry(1.8,.66,.005),[edge,edge,edge,edge,rubber,edge],.30,0,-.0025);
  const band=new T.MeshBasicMaterial({color:0x86acaf});
  mesh(scene,new T.PlaneGeometry(.0018,.66),band,1.194,0,.00005);
  const dots=new T.Group();scene.add(dots);
  const dot=new T.MeshBasicMaterial({color:0xffdf93,opacity:.85,transparent:true});
  const dims=new T.PlaneGeometry(.002,.008);
  for(let i=-15;i<=15;i++)mesh(dots,dims,dot,.020,.014*i,.00015);
  const mark=new T.MeshBasicMaterial({color:0xe5f6e8,opacity:.63,transparent:true});
  for(let i=-10;i<=26;i++){
    const h=i%5===0?.012:.006;
    mesh(dots,new T.PlaneGeometry(.0009,h),mark,i*.01,-.128+h/2,.0001);
  }
  return dots;
}

function buildModel(scene,art){
  const groups=art.labels.body.map(name=>{
    const part=new T.Group();part.name=name;scene.add(part);return part;
  });
  const geometry=new Map();
  for(const item of art.items){
    let g=geometry.get(item.mesh);
    if(!g){
      g=new T.BufferGeometry();
      const {v,f}=art.meshes[item.mesh];
      g.setAttribute('position',new T.BufferAttribute(v,3));
      g.setIndex(new T.BufferAttribute(new Uint32Array(f.buffer,f.byteOffset,f.length),1));
      g.computeVertexNormals();g.computeBoundingSphere();geometry.set(item.mesh,g);
    }
    const [r,gc,b]=item.rgba,color=new T.Color().setRGB(r,gc,b,T.SRGBColorSpace);
    const m=new T.MeshPhongMaterial({color,shininess:31,specular:0x262422});
    const obj=mesh(groups[item.body],g,m,...item.p);
    const [w,x,y,z]=item.q;obj.quaternion.set(x,y,z,w);
  }
  return groups;
}

export function view(canvas,signal){
  const scene=new T.Scene();
  scene.background=new T.Color(0x2d4043);
  scene.fog=new T.Fog(0x34494c,.75,2.7);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.autoClear=false;
  const cam=new T.PerspectiveCamera(33,1,.006,8);cam.up.set(0,0,1);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enablePan=false;orbit.enableDamping=false;orbit.minDistance=.14;orbit.maxDistance=1.1;
  orbit.minPolarAngle=.025;orbit.maxPolarAngle=Math.PI*.497;
  const dots=floor(scene);
  scene.add(new T.HemisphereLight(0xfffbee,0x9fbcd5,1.6));
  for(const [x,y,z,col,power] of [[.5,-.65,.95,0xfff0d9,2.2],[-.5,.5,.4,0xc2e2ff,1.45]]){
    const lamp=new T.DirectionalLight(col,power);lamp.position.set(x,y,z);scene.add(lamp);
  }
  const sm=soft();
  const shadows=[1,6,16].map((id,k)=>{
    const shade=mesh(scene,new T.PlaneGeometry(1,1),
      new T.MeshBasicMaterial({map:sm,transparent:true,opacity:k?.82:.54,depthWrite:false}));
    shade.scale.set(k?.102:.248,k?.074:.174,1);
    return {shade,id};
  });
  const pins=[],pinShape=new T.SphereGeometry(.0029,10,6);
  // Contact points use x-ray markers so they remain visible under a sole.
  const colors=[0x79f3db,0xff7958].map(color=>new T.MeshBasicMaterial({color,
    transparent:true,opacity:.96,depthWrite:false,depthTest:false}));
  for(let i=0;i<60;i++){const dot=mesh(scene,pinShape,colors[0]);dot.renderOrder=3;pins.push(dot)}
  let groups,last,width=0,height=0,preset='three',pending=0,disposed=false;
  const centers={edge:1.15,mat:0,wood:1.75};
  function render(){
    pending=0;
    if(!last||!groups||!width||!height||disposed)return;
    const {lanes,surface}=last;
    const sx=centers[surface],sy=surface==='wood'?-.005:0;
    dots.position.set(sx,0,sy);dots.rotation.z=lanes[0].initial_yaw;
    const origin=cam.position.clone(),target=orbit.target.clone();
    renderer.setScissorTest(true);
    for(let index=0;index<2;index++){
      const lane=lanes[index],{p,q}=lane.pose;
      for(let i=1;i<groups.length;i++){
        groups[i].position.fromArray(p,3*i);
        groups[i].quaternion.set(q[4*i+1],q[4*i+2],q[4*i+3],q[i*4]);
      }
      for(const {shade,id} of shadows){
        const loc=groups[id].position;
        const z=loc.x>1.2?-.0048:.0002;
        shade.position.set(loc.x-.012,loc.y+.004,z);
        if(id!==1)shade.material.opacity=Math.max(.12,.92-15*(loc.z-z));
      }
      pins.forEach((pin,i)=>{
        const hit=lane.contacts[i];
        pin.visible=!!hit;
        if(hit){
          pin.material=colors[hit[0]];
          pin.position.set(hit[2],hit[3],hit[4]);
        }
      });
      const center=new T.Vector3(lane.p[0],lane.p[1],sy);
      cam.position.copy(origin).add(center);cam.lookAt(target.clone().add(center));
      const left=index?Math.floor(width/2):0,w=index?width-left:Math.floor(width/2);
      cam.aspect=w/height;
      cam.fov=Math.max(34,2*Math.atan(Math.tan(17*Math.PI/180)*.74/cam.aspect)*180/Math.PI);
      cam.updateProjectionMatrix();
      renderer.setViewport(left,0,w,height);renderer.setScissor(left,0,w,height);
      renderer.clear();renderer.render(scene,cam);
    }
    cam.position.copy(origin);cam.lookAt(target);
  }
  function draw(){
    if(!pending&&!disposed)pending=requestAnimationFrame(render);
  }
  function camera(name=preset){
    preset=name;
    const [x,y,z,h]=({three:[.336,-.462,.318,.121],side:[0,-.56,.203,.125],
      front:[.575,0,.235,.125],feet:[.217,-.295,.12,.05],top:[0,-.015,.66,.07]})[name];
    orbit.target.set(.014,0,h);cam.position.set(x,y,z);orbit.update();draw();
  }
  function fit(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(width&&height){renderer.setSize(width,height,false);draw()}
  }
  const ro=new ResizeObserver(fit);ro.observe(canvas);
  orbit.addEventListener('change',draw);
  camera();fit();
  signal.addEventListener('abort',()=>{
    disposed=true;cancelAnimationFrame(pending);ro.disconnect();orbit.dispose();
    const set=new Set();
    scene.traverse(obj=>{
      if(obj.geometry)set.add(obj.geometry);
      if(obj.material)for(const m of [].concat(obj.material)){
        if(m.map)set.add(m.map);set.add(m);
      }
    });
    for(const p of [...set,...colors])p.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {camera,build(art){groups=buildModel(scene,art);draw()},
    update(lanes,surface){
      // An expression inside a Python call does not advance the 3-D body.
      // Repaint only new physical states, including a new reset at t = 0.
      const same=last&&last.surface===surface&&lanes.every((lane,i)=>{
        const prev=last.lanes[i];
        return lane.time===prev.time&&lane.contacts.length===prev.contacts.length&&
          ['p','q'].every(k=>lane.pose[k].every((x,j)=>x===prev.pose[k][j]))&&
          lane.contacts.every((point,j)=>point.every((v,k)=>v===prev.contacts[j][k]));
      });
      last={lanes,surface};
      if(!same)draw();
    }};
}
