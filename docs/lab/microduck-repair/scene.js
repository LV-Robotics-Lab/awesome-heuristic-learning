import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// Reduce only the display meshes. The physics worker always receives the
// unmodified, SHA-checked STL files for collision, mass and inertia.
function surface(buffer){
  const view=new DataView(buffer),n=view.getUint32(80,true);
  if(84+50*n!==buffer.byteLength)throw Error('STL triangle table');
  const cells=new Map(),xyz=[],weights=[],ids=[];
  const scale=n>30000?1080:n>4000?1750:3600;
  function index(at){
    const x=view.getFloat32(at,true),y=view.getFloat32(at+4,true),z=view.getFloat32(at+8,true);
    const key=Math.round(x*scale)+Math.round(y*scale)*8192+Math.round(z*scale)*67108864;
    let i=cells.get(key);
    if(i===undefined){
      i=weights.length;cells.set(key,i);
      weights.push(1);xyz.push(x,y,z);
    }else{
      weights[i]++;xyz[3*i]+=x;xyz[3*i+1]+=y;xyz[3*i+2]+=z;
    }
    return i;
  }
  for(let step=0;step<n;step++){
    const p=96+step*50,a=index(p),b=index(p+12),c=index(p+24);
    if(a!==b&&a!==c&&b!==c)ids.push(a,b,c);
  }
  for(let i=0;i<xyz.length;i++)xyz[i]/=weights[Math.floor(i/3)];
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  mesh.setIndex(ids);mesh.computeVertexNormals();mesh.computeBoundingSphere();
  return mesh;
}

function texture(w,h,paint){
  const source=document.createElement('canvas');
  source.width=w;source.height=h;
  paint(source.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(source);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function shadow(){
  return texture(128,128,ctx=>{
    const gradient=ctx.createRadialGradient(64,64,2,64,64,64);
    gradient.addColorStop(0,'rgba(8,27,25,.74)');
    gradient.addColorStop(.53,'rgba(8,27,25,.28)');
    gradient.addColorStop(1,'rgba(8,27,25,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  });
}


function numbers(el,name,fallback){
  const s=el.getAttribute(name);
  return s?s.trim().split(/\s+/).map(Number):fallback;
}
function rotation(q,a,i=0){q.set(a[i+1],a[i+2],a[i+3],a[i]).normalize()}
function shape(appearance,meshes){
  const xml=new DOMParser().parseFromString(appearance.xml,'application/xml');
  const duck=new T.Group(),materials=new Map(),parts=new Map(),ids=appearance.names.body;
  for(const name of ids){const part=new T.Group();part.name=name;duck.add(part)}
  const pack=new T.Group();pack.name='backpack_payload';duck.add(pack);
  pack.add(new T.Mesh(new T.BoxGeometry(.04,.04,.03),new T.MeshStandardMaterial({color:0xf86736})));
  for(const node of xml.querySelectorAll('asset > material[rgba]')){
    const [r,g,b]=numbers(node,'rgba');
    const color=new T.Color().setRGB(r,g,b,T.SRGBColorSpace);
    materials.set(node.getAttribute('name'),new T.MeshStandardMaterial({color,metalness:.12,roughness:.48}));
  }
  const visual=xml.querySelectorAll('body > geom[class="visual"]');
  if(visual.length!==67)throw Error('Missing visual geometry');
  for(const el of visual){
    const key=el.getAttribute('mesh');
    const material=materials.get(el.getAttribute('material'));
    const parent=duck.children[ids.indexOf(el.parentNode.getAttribute('name'))];
    if(!parent||!material)throw Error('Missing part '+key);
    if(!parts.has(key))parts.set(key,surface(meshes.get(key+'.stl')));
    const part=new T.Mesh(parts.get(key),material);
    part.position.fromArray(numbers(el,'pos',[0,0,0]));
    rotation(part.quaternion,numbers(el,'quat',[1,0,0,0]));
    parent.add(part);
  }
  for(const name of ['left_foot','right_foot','mouth_tip']){
    const site=xml.querySelector('site[name="'+name+'"]'),pin=new T.Group();
    pin.name=name;pin.position.fromArray(numbers(site,'pos'));
    duck.children[ids.indexOf(site.parentNode.getAttribute('name'))].add(pin);
  }
  return duck;
}
function runway(){
  return texture(3072,1024,(g,w,h)=>{
    g.fillStyle='#cedcde';g.fillRect(0,0,w,h);
    g.translate(512,512);g.scale(1.024,1.024);
    g.fillStyle='#e6ebe7';g.fillRect(-500,-182,3000,364);
    for(let i=-500;i<2500;i+=50){
      g.fillStyle=i%250?'#d4dfdc':'#bed0cb';g.fillRect(i,-182,1.1,364);
      for(const side of [-1,1]){
        g.fillStyle='#f8fbf7';g.fillRect(i,side*182,50,side*6);
        g.fillStyle=i%250?'#90afac':'#355c61';
        g.fillRect(i,side*182,i%250?1:2,side*(i%250?-10:-27));
        if(i%250===0){
          g.save();g.translate(i,side*221);if(side<0)g.rotate(Math.PI);
          g.font='bold 35px system-ui';g.textAlign='center';g.fillStyle='#416169';
          g.fillText((i/1000)+' m',0,12);g.restore();
        }
      }
    }
    for(let x=-300;x<2500;x+=150){
      g.strokeStyle='#c3d4d1';g.lineWidth=3;
      g.beginPath();g.moveTo(x,-10);g.lineTo(x+12,0);g.lineTo(x,10);g.stroke();
    }
    g.fillStyle='#ea6939';g.fillRect(-2,-181,4,362);
  });
}
function lane(duck,track,soft){
  const scene=new T.Scene();
  scene.background=new T.Color('#cedcde');scene.fog=new T.Fog('#cedcde',.98,3.6);
  scene.add(duck,new T.HemisphereLight(0xffffff,0xb5ccce,1.85));
  for(const [x,y,z,color,strength] of [[1,-.45,1.25,0xfff5df,2.35],[-1,.35,.75,0xe2eaff,2.5]]){
    const light=new T.DirectionalLight(color,strength);
    light.position.set(x,y,z);scene.add(light);
  }
  const plane=new T.Mesh(new T.PlaneGeometry(3,1),new T.MeshBasicMaterial({map:track}));
  const ground=new T.Group();
  plane.position.x=1;ground.add(plane);scene.add(ground);
  const marks=['trunk_base','left_foot','right_foot','mouth_tip'].map((name,i)=>{
    const size=[.27,.115,.115,.105][i];
    const disc=new T.Mesh(new T.PlaneGeometry(size,size*.73),
      new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false}));
    ground.add(disc);
    return [duck.getObjectByName(name),disc];
  });
  const xyz=new T.Vector3(),indices=[];
  let pitch=0;
  function set(meta,env){
    pitch=meta.pitch*Math.PI/180;ground.rotation.y=-pitch;
    plane.material.color.set(env==='env_04'?'#c5edff':0xffffff);
    for(const [i,part] of duck.children.entries()){
      indices[i]=meta.names.body.indexOf(part.name);
      part.visible=indices[i]>=0;
    }
  }
  function move(state){
    duck.children.forEach((part,i)=>{
      if(indices[i]<0)return;
      part.position.fromArray(state.body,indices[i]*3);
      rotation(part.quaternion,state.quat,indices[i]*4);
    });
    duck.updateMatrixWorld(true);
    for(const [i,[pin,disc]] of marks.entries()){
      pin.getWorldPosition(xyz);
      const h=xyz.z-xyz.x*Math.tan(pitch);
      disc.position.set(xyz.x/Math.cos(pitch),xyz.y,.00025);
      disc.material.opacity=i===0?.40:Math.max(.03,.88-.72*Math.min(1,h/.04));
    }
  }
  return {scene,set,move};
}
// Shared Pollen rendering helpers. Physics uses each experiment's own scene.
export {shape,shadow,texture};
export function arena(host,worlds,meshes){
  const base=shape(worlds.env_02,meshes),track=runway(),spot=shadow();
  const pair=[lane(base,track,spot),lane(base.clone(),track,spot)];
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
  renderer.setScissorTest(true);host.prepend(renderer.domElement);
  const cam=new T.PerspectiveCamera(39,1,.008,8);
  cam.up.set(0,0,1);cam.position.set(.33,-.39,.17);
  const control=new OrbitControls(cam,renderer.domElement);
  control.enablePan=false;control.maxPolarAngle=1.48;control.minDistance=.16;control.maxDistance=2.7;
  const renderCam=cam.clone(),target=new T.Vector3();
  let width=0,height=0,states=[],focus='pair',env='env_02';
  function draw(){
    if(!width||!height||!states.length)return;
    const ids=focus==='pair'?[0,1]:[Number(focus)];
    const w=Math.floor(width/ids.length);
    for(const [j,id] of ids.entries()){
      const p=states[id].body;
      target.set(p[3]+.012,p[4],Math.max(.057,.069+.44*(p[5]-p[3]*Math.tan(worlds[env].pitch*Math.PI/180)))+p[3]*Math.tan(worlds[env].pitch*Math.PI/180));
      renderCam.position.copy(cam.position).sub(control.target).multiplyScalar(Math.max(.94,.76*height/w)).add(target);
      renderCam.aspect=w/height;renderCam.lookAt(target);renderCam.updateProjectionMatrix();
      const span=j?width-w:w;
      renderer.setViewport(j*w,0,span,height);renderer.setScissor(j*w,0,span,height);
      renderer.render(pair[id].scene,renderCam);
    }
  }
  function configure(key){
    env=key;
    pair.forEach(p=>p.set(worlds[env],env));
  }
  function show(data){
    states=data;
    pair.forEach((p,id)=>p.move(states[id]));
    draw();
  }
  function setFocus(id){focus=id;draw()}
  function center(){cam.position.set(.33,-.39,.17);control.update();draw()}
  const resize=new ResizeObserver(()=>{
    width=host.clientWidth;height=host.clientHeight;
    if(width&&height){renderer.setSize(width,height,false);draw()}
  });
  resize.observe(host);control.addEventListener('change',draw);
  function close(){
    resize.disconnect();control.removeEventListener('change',draw);control.dispose();
    const dispose=new Set([track,spot]);
    for(const p of pair)p.scene.traverse(o=>{
      if(o.geometry)dispose.add(o.geometry);
      if(o.material)dispose.add(o.material);
    });
    for(const x of dispose)x.dispose();
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }
  configure(env);
  return {configure,show,setFocus,center,close};
}
