
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {verified} from '../upstream.js';
import {pinned} from './pin.js';

const tint=(color,roughness=.66,metalness=.06)=>new T.MeshStandardMaterial({color,roughness,metalness});
const vals=(node,prop,defaults)=>node.hasAttribute(prop)?node.getAttribute(prop).trim().split(/\s+/).map(Number):defaults;
function child(parent,geometry,material){
  const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh;
}
function meshParts(buffer,parts){
  const reader=new DataView(buffer);
  const shapes={};
  for(const [name,[offset,count,n]] of Object.entries(parts)){
    const pos=new Float32Array(3*count),normal=new Float32Array(3*count);
    let p=offset;
    for(let i=0;i<count;i++){
      for(let j=0;j<3;j++)pos[3*i+j]=reader.getInt16(p+2*j,true)/50000;
      for(let j=0;j<3;j++)normal[3*i+j]=reader.getInt8(p+6+j)/127;
      p+=9;
    }
    const ix=count>65535?new Uint32Array(n):new Uint16Array(n);
    for(let i=0,last=0;i<n;i++){
      let delta=0,bits=0,value;
      do{
        value=reader.getUint8(p++);delta|=(value&127)<<bits;bits+=7;
      }while(value&128);
      last+=(delta>>>1)^-(delta&1);
      if(last<0||last>=count)throw Error('Invalid triangle');
      ix[i]=last;
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('normal',new T.BufferAttribute(normal,3));
    geo.setIndex(new T.BufferAttribute(ix,1));
    geo.normalizeNormals();
    shapes[name]=geo;
  }
  return shapes;
}
async function assets(signal){
  async function get(file,digest){
    const r=await fetch(new URL(file+'?v='+digest.slice(0,12),import.meta.url),{signal});
    if(!r.ok)throw Error('Missing Go2 geometry');
    const body=file.endsWith('bin')?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
    return verified(await body.arrayBuffer(),digest);
  }
  const manifest=JSON.parse(new TextDecoder().decode(await get('parts.json',pinned.local['parts.json'])));
  const packed=await get('parts.bin',manifest.sha256);
  return meshParts(packed,manifest.parts);
}

function robot(scene,info,shapes){
  const xml=new DOMParser().parseFromString(info.xml,'application/xml');
  if(xml.querySelector('parsererror'))throw Error('Invalid visual metadata');
  const mats={metal:tint(0xcfd8e1,.47,.42),black:tint(0x172129,.49,.24),gray:tint(0x95a5b6,.47,.26),white:tint(0xf3fbff,.61)};
  const bodies=info.bodies.map(name=>{
    const group=new T.Group();group.name=name;scene.add(group);return group;
  });
  for(const geom of xml.querySelectorAll('worldbody geom[class="visual"]')){
    const b=bodies[info.bodies.indexOf(geom.parentElement.getAttribute('name'))];
    const material=mats[geom.getAttribute('material')],shape=shapes[geom.getAttribute('mesh')];
    if(!shape||!b||!material)throw Error('Unexpected visual');
    const obj=child(b,shape,material);
    obj.position.fromArray(vals(geom,'pos',[0,0,0]));
    const [w,x,y,z]=vals(geom,'quat',[1,0,0,0]);
    obj.quaternion.set(x,y,z,w).normalize();
  }
  return bodies;
}

function floor(scene){
  const paper=document.createElement('canvas');
  paper.width=2048;paper.height=1536;
  const c=paper.getContext('2d');
  c.translate(1024,768);c.scale(320,-320);c.translate(-1,0);
  c.fillStyle='#bfcbd1';c.fillRect(-2.2,-2.4,6.4,4.8);
  const line=(a,b,x,y,color,width)=>{
    c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  };
  c.fillStyle='#d6dfe1';c.fillRect(-.67,-.63,3.34,1.26);
  for(let i=-15;i<=20;i++){
    const color=i%4?'#bac9ce':'#adbec4';
    line(i/4,-2.4,i/4,2.4,color,.002);
    line(-2.2,i/4,4.2,i/4,color,.002);
  }
  for(const j of [-1,1]){
    line(-.67,j*.63,2.67,j*.63,'#edf3f2',.027);
    for(let i=0;i<=20;i++)line(i/10,j*.6,i/10,j*(i%5?.578:.547),'#718689',.004);
  }
  c.setLineDash([.075,.049]);line(.03,0,1.81,0,'#839ba2',.007);c.setLineDash([]);
  line(0,-.46,0,.46,'#355c6c',.012);
  function label(word,x,y,color,size){
    c.save();c.translate(x,y);c.scale(.01,-.01);c.font='bold '+size+'px sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(word,0,0);c.restore();
  }
  for(let i=0;i<3;i++)for(const sign of [-1,1])label(i+' m',i,sign*.48,i===2?'#006c65':'#536e77',10);
  for(let i=0;i<5;i++){
    const x=.4+i*.28;
    c.beginPath();c.moveTo(x-.035,-.035);c.lineTo(x,0);c.lineTo(x-.035,.035);
    c.strokeStyle='#82999e';c.lineWidth=.009;c.stroke();
  }
  c.beginPath();c.arc(2,0,.15,0,2*Math.PI);c.fillStyle='#91d6c6';c.fill();
  c.lineWidth=.016;c.strokeStyle='#007c71';c.stroke();
  line(1.94,0,2.06,0,'#007065',.009);line(2,-.06,2,.06,'#007065',.009);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;c.beginPath();c.arc(2,0,.198,a-.3,a+.3);c.strokeStyle='#087a72';c.lineWidth=.007;c.stroke();
  }
  const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map:tex});
  const base=child(scene,new T.PlaneGeometry(6.4,4.8),mat);base.position.x=1;
  const plane=child(scene,new T.PlaneGeometry(100,100),new T.MeshBasicMaterial({color:0xbfcbd1}));
  plane.position.z=-.001;
}
function shadow(scene){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),fade=ctx.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'#152034cf');fade.addColorStop(.61,'#18354960');fade.addColorStop(1,'#1b334600');
  ctx.fillStyle=fade;ctx.fillRect(0,0,96,96);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const tile=new T.PlaneGeometry(1,1);
  const areas=Array.from({length:5},()=>child(scene,tile,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false})));
  const local=new T.Vector3(0,0,-.213),foot=new T.Vector3();
  return (groups,p)=>{
    const base=groups[1].position;
    areas[0].scale.set(.93,.56,1);
    areas[0].position.set(base.x-.02,base.y+.02,.001);
    areas[0].rotation.z=Math.atan2(2*(p[3]*p[6]+p[4]*p[5]),1-2*(p[5]*p[5]+p[6]*p[6]));
    areas[0].material.opacity=.49;
    for(let j=0;j<4;j++){
      const calf=groups[4+j*3],patch=areas[j+1];
      foot.copy(local).applyQuaternion(calf.quaternion).add(calf.position);
      const u=Math.max(0,foot.z-.022);
      patch.position.set(foot.x,foot.y,.0015);
      patch.scale.set(.13+u,.09+u,1);
      patch.material.opacity=Math.max(.2,.89-7*u);
    }
  };
}

function trail(scene){
  const shape=new T.BufferGeometry(),points=new Float32Array(2502*3);
  const v=new T.BufferAttribute(points,3);
  shape.setAttribute('position',v);shape.setDrawRange(0,0);
  const line=new T.Line(shape,new T.LineBasicMaterial({color:0x12588e}));line.frustumCulled=false;scene.add(line);
  const now=child(scene,new T.RingGeometry(.032,.045,20),new T.MeshBasicMaterial({color:0x085687}));
  let last=null,end=0;
  return (path,n,p)=>{
    if(last!==path){last=path;end=0}
    for(;end<path.length;end++){
      const [x,y]=path[end];v.setXYZ(end,x,y,.003);
    }
    v.needsUpdate=true;
    shape.setDrawRange(0,Math.min(n+1,end));
    now.position.set(p[0],p[1],.0035);
  };
}
function pushArrow(scene){
  const g=new T.Group();scene.add(g);
  const mat=new T.MeshBasicMaterial({color:0xff522a});
  const shaft=child(g,new T.CylinderGeometry(.013,.013,1,10),mat);
  const head=child(g,new T.ConeGeometry(.042,.112,14),mat);
  const tail=child(g,new T.SphereGeometry(.021,12,8),mat);
  return (p,f)=>{
    g.visible=!!f;
    if(!f)return;
    g.position.set(p[0],p[1],p[2]+.085);
    g.rotation.z=f>0?0:Math.PI;
    const l=.27+.003*Math.abs(f);
    head.position.y=-.114;shaft.scale.y=l;shaft.position.y=-.17-l/2;tail.position.y=-.17-l;
  };
}
function clean(scene){
  const geometries=new Set(),textures=new Set(),materials=new Set();
  scene.traverse(x=>{
    if(x.geometry)geometries.add(x.geometry);
    if(x.material){materials.add(x.material);if(x.material.map)textures.add(x.material.map)}
  });
  [...geometries,...textures,...materials].forEach(x=>x.dispose());
}

export async function prepare(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return info=>skeleton(canvas,signal,info);
  const shapes=await assets(signal);
  signal.throwIfAborted();
  return info=>{
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
    canvas.dataset.engine='webgl2';renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    const scene=new T.Scene();
    scene.background=new T.Color(0xd7e3e5);
    scene.fog=new T.FogExp2(0xdbe4e6,.077);
    const ambient=new T.HemisphereLight(0xe9f8ff,0xe0d9c5,1.65);ambient.position.z=4;scene.add(ambient);
    const key=new T.DirectionalLight(0xfff1dc,2.4);key.position.set(3,-4,6);scene.add(key);
    const rim=new T.DirectionalLight(0xb8dcfa,1.3);rim.position.set(-1,3,3);scene.add(rim);
    floor(scene);
    const groups=robot(scene,info,shapes),plot=trail(scene),shadows=shadow(scene),force=pushArrow(scene);
    const cam=new T.PerspectiveCamera(34,1,.015,65);cam.up.set(0,0,1);
    const controls=new OrbitControls(cam,canvas);
    controls.enablePan=false;controls.minDistance=.56;controls.maxDistance=6.4;
    controls.maxPolarAngle=Math.PI*.48;
    let manual=false,mode='track',busy=false,last,history;
    const ray=new T.Vector3(),center=new T.Vector3();
    const draw=()=>{if(!busy&&last)renderer.render(scene,cam)};
    controls.addEventListener('start',()=>{manual=true});
    controls.addEventListener('change',draw);
    function render(s,trail,forced=false){
      if(!s)return;
      if(last?.body===s.body&&s.force===last.force&&!forced)return;
      last=s;history=trail;
      const p=s.xyz;
      for(let i=1;i<groups.length;i++){
        const b=groups[i],q=3*groups.length+i*4;
        b.position.fromArray(s.body,3*i);
        b.quaternion.set(s.body[q+1],s.body[q+2],s.body[q+3],s.body[q]).normalize();
      }
      shadows(groups,p);plot(trail,Math.round(s.time/.004),p);force(p,s.force);
      const fit=Math.max(1,1.24/cam.aspect);
      if(manual)ray.copy(cam.position).sub(controls.target);
      if(mode==='wide'){
        center.set(1,0,.1);
        if(!manual)ray.set(.24,-1.9,1.82).multiplyScalar(Math.max(1,1.96/cam.aspect));
      }else if(mode==='top'){
        center.set(1,0,.06);
        if(!manual)ray.set(0,-.003,2.1).multiplyScalar(Math.max(1,2.69/cam.aspect));
      }else{
        center.set(p[0]+.13,p[1]*.8,.164);
        if(!manual)ray.set(.91,-1.16,.63).multiplyScalar(fit);
      }
      busy=true;controls.target.copy(center);cam.position.copy(center).add(ray);controls.update();busy=false;draw();
    }
    function size(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w&&h){
        renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
        if(last)render(last,history,true);
      }
    }
    const ro=new ResizeObserver(size);ro.observe(canvas);size();
    signal.addEventListener('abort',()=>{
      last=null;ro.disconnect();controls.dispose();clean(scene);renderer.dispose();renderer.forceContextLoss();
    },{once:true});
    return {render,camera(name){mode=name;manual=false;render(last,history,true)}};
  };
}

// Canvas fallback. Use the same world-frame joints and foot offsets in side view.
function skeleton(canvas,signal,info){
  canvas.dataset.engine='kinematics';
  const ctx=canvas.getContext('2d');
  let current;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!current)return;
    canvas.width=w*2;canvas.height=h*2;ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle='#d6dfe1';ctx.fillRect(0,0,w,h);
    const k=Math.min(w/3.14,h/.94),at=(x,z)=>[w/2+(x-1)*k,h*.60+(.08-z)*k];
    const b=current.body,xy=i=>at(b[i*3],b[i*3+2]);
    function line(a,c,color,width){
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...c);ctx.strokeStyle=color;ctx.lineWidth=k*width;ctx.lineCap='round';ctx.stroke();
    }
    line(at(-.4,0),at(2.4,0),'#86979e',.012);line(at(1.85,0),at(2.15,0),'#008574',.04);
    line(xy(2),xy(8),'#263848',.113);line(xy(2),xy(8),'#a5b6c2',.077);
    for(let i=2;i<=11;i+=3){
      const q=3*info.bodies.length+4*(i+2);
      const foot=new T.Vector3(0,0,-.213).applyQuaternion(new T.Quaternion(b[q+1],b[q+2],b[q+3],b[q]));
      line(xy(i),xy(i+1),'#233348',.059);line(xy(i+1),xy(i+2),'#576b80',.045);
      line(xy(i+2),at(foot.x+b[3*(i+2)],foot.z+b[3*(i+2)+2]),'#122236',.031);
    }
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {render(s){current=s;draw()},camera(){}};
}

// Share the licensed geometry with the independent zou4 exam.
export {assets as go2Parts,robot as go2Model};
