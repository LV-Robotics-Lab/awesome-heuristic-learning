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

function materials(xml){
  const mats=new Map();
  for(const m of xml.querySelectorAll('asset > material')){
    const [r,g,b]=values(m,'rgba');
    const color=new T.Color().setRGB(r,g,b,T.SRGBColorSpace);
    mats.set(m.getAttribute('name'),new T.MeshStandardMaterial({color,metalness:.12,roughness:.46}));
  }
  return mats;
}
const values=(el,key)=>el.getAttribute(key).trim().split(/\s+/).map(Number);
function pose(q,a,i=0){
  q.set(a[i+1],a[i+2],a[i+3],a[i]).normalize();
}

function assemble(xml,meshes,meta){
  const surfaces=new Map(),mats=materials(xml);
  const base=new T.Group();
  for(const name of meta.bodies){const part=new T.Group();part.name=name;base.add(part)}
  const elements=xml.querySelectorAll('body > geom[class="visual"]');
  if(elements.length!==70)throw Error('Unexpected number of visual geometries');
  for(const el of elements){
    const name=el.getAttribute('mesh'),material=mats.get(el.getAttribute('material'));
    const body=base.children[meta.bodies.indexOf(el.parentElement.getAttribute('name'))];
    if(!body||!material||!meshes.has(name+'.stl'))throw Error('Missing visual geometry '+name);
    if(!surfaces.has(name))surfaces.set(name,surface(meshes.get(name+'.stl')));
    const mesh=new T.Mesh(surfaces.get(name),material);mesh.name=name;
    mesh.position.fromArray(values(el,'pos'));pose(mesh.quaternion,values(el,'quat'));body.add(mesh);
  }
  return base;
}

function texture(w,h,paint){
  const source=document.createElement('canvas');
  source.width=w;source.height=h;
  paint(source.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(source);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function runway(){
  return texture(3072,1024,(ctx,w,h)=>{
    ctx.fillStyle='#d8e3e0';ctx.fillRect(0,0,w,h);
    ctx.translate(512,512);ctx.scale(1.024,1.024);
    ctx.fillStyle='#edf1ea';ctx.fillRect(-500,-206,3000,412);
    for(const side of [-1,1]){
      ctx.fillStyle='#f5faf4';ctx.fillRect(-500,side*207,3000,5);
      ctx.fillStyle='#93aaa6';ctx.fillRect(-500,side*207,3000,1.5);
      for(let x=-500;x<=2500;x+=25) {
        const major=x%500===0;
        const len=major?38:x%100===0?22:9;
        ctx.fillStyle=major?'#2d514f':x%100===0?'#66928d':'#98aca5';
        ctx.fillRect(x-1,side*207,major?4:1.6,-side*len);
        if(!major||x<0||x>2000)continue;
        ctx.save();ctx.translate(x,side*249);if(side<0)ctx.rotate(Math.PI);
        ctx.textAlign='center';ctx.fillStyle='#3a6661';ctx.font='bold 40px system-ui';
        ctx.fillText((x/1000)+' m',0,15);ctx.restore();
      }
    }
    for(let x=-500;x<2500;x+=100){
      ctx.fillStyle='#d8e2db';ctx.fillRect(x,-202,1.2,405);
      for(let y=-100;y<=100;y+=100)ctx.fillRect(x,y,100,1.2);
    }
    for(let x=95;x<2000;x+=185){
      ctx.strokeStyle='#c1d2ca';ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(x,-12);ctx.lineTo(x+13,0);ctx.lineTo(x,12);ctx.stroke();
    }
    for(let i=0;i<24;i++){
      ctx.fillStyle=i%2?'#225450':'#87b9ae';ctx.fillRect(2000,-204+i*17,17,17);
      ctx.fillStyle=i%2?'#87b9ae':'#225450';ctx.fillRect(2017,-204+i*17,17,17);
    }
    ctx.fillStyle='#e65c26';ctx.fillRect(-2,-202,4,405);ctx.fillRect(1997,-204,3,408);
  });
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

function stage(duck,map,spot){
  const scene=new T.Scene();
  scene.background=new T.Color('#d8e3e0');scene.fog=new T.Fog('#d8e3e0',1.15,5);
  scene.add(duck,new T.HemisphereLight(0xffffff,0xb5ccc8,1.9));
  for(const [x,y,z,color,strength] of [[1,-.6,1.4,0xfff6ed,2.1],[-1,.5,.65,0xd7ebff,2.4]]){
    const light=new T.DirectionalLight(color,strength);
    light.position.set(x,y,z);scene.add(light);
  }
  const ground=new T.Mesh(new T.PlaneGeometry(3,1),new T.MeshBasicMaterial({map}));
  ground.position.x=1;scene.add(ground);
  const shadows=[.23,.115,.115].map(w=>{
    const p=new T.Mesh(new T.PlaneGeometry(w,w*.82),new T.MeshBasicMaterial({map:spot,transparent:true,depthWrite:false}));
    scene.add(p);return p;
  });
  const soles=[0x057e8a,0xc85a2c].map(color=>{
    const p=new T.Mesh(new T.RingGeometry(.017,.020,32),new T.MeshBasicMaterial({color,transparent:true,opacity:.92}));
    scene.add(p);return p;
  });
  const pulse=new T.Group();
  const amber=new T.MeshBasicMaterial({color:0xf65a22,depthTest:false,depthWrite:false});
  const shaft=new T.Mesh(new T.CylinderGeometry(.0035,.0035,.115,10),amber);
  const head=new T.Mesh(new T.ConeGeometry(.015,.035,12),amber);
  shaft.position.y=-.09;head.position.y=-.0175;shaft.renderOrder=head.renderOrder=10;
  pulse.add(head,shaft);scene.add(pulse);
  const pathBuffer=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(3*128),3);
  pathBuffer.setAttribute('position',points);
  const route=new T.Line(pathBuffer,new T.LineBasicMaterial({color:0x367a72,transparent:true,opacity:.8}));
  route.frustumCulled=false;scene.add(route);
  function update(f){
    duck.children.forEach((part,i)=>{
      part.position.fromArray(f.bodies,i*3);pose(part.quaternion,f.rot,i*4);
    });
    shadows[0].position.set(f.q[0],f.q[1],.00018);
    shadows[0].material.opacity=Math.min(.74,.036/Math.max(.05,f.q[2]));
    for(let i=0;i<2;i++){
      const j=8*i,m=f.markers,h=shadows[i+1];
      h.position.set(m[j],m[j+1],.00022);
      h.material.opacity=Math.min(.84,.01/Math.max(.01,m[j+2]));
      const s=soles[i];s.visible=!!m[j+7];
      s.position.set(m[j+3],m[j+4],.0005);
      s.scale.setScalar(.68+.35*Math.min(1,Math.max(0,m[j+6])/8));
    }
    const [fx,fy]=f.force,n=Math.hypot(fx,fy);
    pulse.visible=!!n;
    if(n){
      pulse.position.set(f.q[0]-.04*fx/n,f.q[1]-.04*fy/n,f.q[2]);
      pulse.rotation.z=Math.atan2(fy,fx)-Math.PI/2;
    }
    for(let i=0;i<f.trail.length;i+=2)points.setXYZ(i/2,f.trail[i],f.trail[i+1],.00033);
    points.needsUpdate=true;pathBuffer.setDrawRange(0,f.trail.length/2);
  }
  return {scene,update};
}

export function arena(host,texts,meshes,meta){
  const xml=new DOMParser().parseFromString(texts['model/robot_walk.xml'],'application/xml');
  const model=assemble(xml,meshes,meta);
  const map=runway(),spot=shadow();
  const lanes=[stage(model,map,spot),stage(model.clone(),map,spot)];
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
  renderer.setScissorTest(true);host.prepend(renderer.domElement);
  const camera=new T.PerspectiveCamera(39,1,.008,8);
  camera.up.set(0,0,1);camera.position.set(.29,-.45,.31);
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enablePan=false;orbit.minDistance=.115;orbit.maxDistance=3.1;
  orbit.maxPolarAngle=1.52;
  const poses=[null,null],view=camera.clone(),target=new T.Vector3();
  let angle='follow',width=0,height=0,dual=false;
  function render(){
    if(!width||!height||!poses[0])return;
    const count=dual?2:1,w=Math.floor(width/count);
    for(let i=0;i<count;i++){
      const f=poses[i];
      const wide=angle==='track',feet=angle==='feet';
      target.set(wide?1:f.q[0]+.015,wide?0:f.q[1],wide?.03:feet?.052:Math.min(.124,.057+.52*f.q[2]));
      const aspect=w/height;
      const zoom=wide?Math.max(.55,1.9/aspect):Math.max(1,.84/aspect);
      view.position.copy(camera.position).sub(orbit.target).multiplyScalar(zoom).add(target);
      view.aspect=aspect;view.lookAt(target);view.updateProjectionMatrix();
      const span=i?width-w:w;
      renderer.setViewport(i*w,0,span,height);renderer.setScissor(i*w,0,span,height);
      renderer.render(lanes[i].scene,view);
    }
  }
  function preset(value){
    angle=value;
    orbit.target.set(0,0,0);
    camera.position.set(...({follow:[.32,-.46,.184],side:[.003,-.523,.086],
      track:[.003,-1.45,1.31],feet:[.112,-.205,.07],over:[.001,-.01,.60]})[angle]);
    orbit.update();render();
  }
  function show(a,b){
    if(!a)return;
    poses[0]=a;poses[1]=b;dual=!!b;
    lanes[0].update(a);if(b)lanes[1].update(b);render();
  }
  const resize=new ResizeObserver(()=>{
    width=host.clientWidth;height=host.clientHeight;
    if(width&&height){renderer.setSize(width,height,false);render()}
  });
  preset(angle);resize.observe(host);
  orbit.addEventListener('change',render);
  function close(){
    orbit.removeEventListener('change',render);orbit.dispose();resize.disconnect();
    const disposable=new Set([map,spot]);
    for(const {scene} of lanes)scene.traverse(o=>{
      if(o.geometry)disposable.add(o.geometry);
      if(o.material)disposable.add(o.material);
    });
    for(const obj of disposable)obj.dispose();
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }
  return {show,preset,close};
}
