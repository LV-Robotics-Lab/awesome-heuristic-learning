import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {go2Parts,go2Model} from '../go2/scene.js';

// The camera and markers only read the body poses from mj_kinematics.
function mesh(parent,geometry,material){
  const part=new T.Mesh(geometry,material);
  parent.add(part);
  return part;
}
const material=(color,roughness=.81)=>new T.MeshStandardMaterial({color,roughness});
const solid=color=>new T.MeshBasicMaterial({color});
function floor(scene){
  const paper=document.createElement('canvas');paper.width=2048;paper.height=1024;
  const g=paper.getContext('2d');
  g.translate(320,512);g.scale(160,-160);
  g.fillStyle='#ccd7dc';g.fillRect(-2,-3.2,12.8,6.4);
  g.fillStyle='#e3eaeb';g.fillRect(-1,-1.2,10,2.4);
  const line=(x,y,a,b,color,width)=>{
    g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=color;g.lineWidth=width;g.stroke();
  };
  for(let i=-12;i<=44;i++){
    const c=i%4?'#bccbd0':'#a5bbc2';
    line(i*.25,-3.2,i*.25,3.2,c,.005);
    line(-2,i*.25,11,i*.25,c,.005);
  }
  for(const dir of [1,-1]){
    line(-1,dir*1.2,9,dir*1.2,'#ffffff',.045);
    for(let i=0;i<=80;i++){
      line(i*.1,dir*1.26,i*.1,dir*(i%5?1.31:1.37),'#486475',.008);
    }
    for(let i=0;i<=8;i++){
      g.save();g.translate(i,dir*1.50);g.scale(.008,-.008);
      g.fillStyle='#375466';g.textAlign='center';g.font='600 18px sans-serif';g.fillText(i+' m',0,0);
      g.restore();
    }
  }
  g.setLineDash([.085,.085]);line(-.9,0,9,0,'#788f99',.012);g.setLineDash([]);
  line(0,-1.15,0,1.15,'#7a8e94',.018);
  const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const ground=mesh(scene,new T.PlaneGeometry(12.8,6.4),new T.MeshStandardMaterial({map:tex,roughness:.9}));
  ground.position.x=4.4;ground.receiveShadow=true;
  mesh(scene,new T.PlaneGeometry(110,110),material(0xcbd7db)).position.z=-.002;
  const slab=new T.BoxGeometry(),edge=new T.EdgesGeometry(slab);
  const slate=material(0x547089),amber=material(0xe3a15a);
  const trim=new T.LineBasicMaterial({color:0xe4d3b9,transparent:true,opacity:.56});
  const blocks=Array.from({length:12},(_,i)=>{
    const piece=mesh(scene,slab,i%2?amber:slate);
    piece.receiveShadow=piece.castShadow=true;
    piece.add(new T.LineSegments(edge,trim));
    return piece;
  });
  const green=material(0x058772);
  for(const y of [-.75,.75]){
    const marker=mesh(scene,new T.CylinderGeometry(.025,.025,.70,18),green);
    marker.rotation.x=Math.PI/2;marker.position.set(3.2,y,.35);
    const end=mesh(scene,new T.CylinderGeometry(.026,.026,.048,18),solid(0xbffbe4));
    end.rotation.x=Math.PI/2;end.position.set(3.2,y,.673);
  }
  let previous;
  return field=>{
    if(previous===field.seed)return;
    previous=field.seed;
    field.slabs.forEach(({size,pos,quat},i)=>{
      const b=blocks[i], [w,x,y,z]=quat;
      b.position.fromArray(pos);b.scale.set(...size.map(n=>2*n));b.quaternion.set(x,y,z,w).normalize();
    });
  };
}
function pathLine(scene){
  const history=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(5001*3),3);
  history.setAttribute('position',points);
  const line=new T.Line(history,new T.LineBasicMaterial({color:0x008d81}));
  line.frustumCulled=false;scene.add(line);
  let first=null,n=0;
  return (historyData,t)=>{
    if(historyData!==first){n=0;first=historyData}
    if(n<historyData.length){
      for(;n<historyData.length;n++){
        const p=historyData[n];
        points.setXYZ(n,p[3],p[4],.093);
      }
      points.needsUpdate=true;
    }
    history.setDrawRange(0,Math.min(n,Math.round(t*500)+1));
  };
}
function arrows(scene){
  const dir=new T.Vector3(1,0,0),origin=new T.Vector3();
  const heading=new T.ArrowHelper(dir,origin,.30,0x00776b,.094,.070);
  const kick=new T.ArrowHelper(dir,origin,.51,0xff3910,.146,.118);
  scene.add(heading,kick);
  heading.line.visible=kick.line.visible=false;
  const stem=(arrow,radius,len,color)=>{
    const m=mesh(arrow,new T.CylinderGeometry(radius,radius,len,12),solid(color));
    m.position.y=len/2;
  };
  stem(heading,.009,.218,0x00776b);stem(kick,.017,.38,0xff3910);
  return ({pose,pulse,t,heading:h})=>{
    heading.visible=h!=null;
    if(heading.visible){
      dir.set(Math.cos(h),Math.sin(h),0);
      heading.position.fromArray(pose,3).addScaledVector(dir,.24);
      heading.position.z=.134;heading.setDirection(dir);
    }
    kick.visible=!!pulse&&t-pulse.t<=.36;
    if(kick.visible){
      dir.fromArray(pulse.delta).normalize();
      kick.position.fromArray(pose,3).addScaledVector(dir,-.62);
      kick.position.z+=.06;kick.setDirection(dir);
    }
  };
}

export async function prepare(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return info=>sideView(canvas,signal,info);
  const shapes=await go2Parts(signal);
  signal.throwIfAborted();
  return info=>{
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
    canvas.dataset.engine='webgl2';renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    const scene=new T.Scene();scene.background=new T.Color(0xdbe5e8);
    scene.fog=new T.FogExp2(0xdbe5e8,.066);
    const sky=new T.HemisphereLight(0xe9f8ff,0xddd6c3,1.52);
    sky.position.z=4;scene.add(sky);
    const key=new T.DirectionalLight(0xfff1dc,2.1);
    key.castShadow=true;key.shadow.mapSize.set(768,768);
    Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.2,far:14});
    key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00045;key.shadow.normalBias=.003;
    scene.add(key,key.target);
    const rim=new T.DirectionalLight(0xc4deff,1.3);rim.position.set(1,2,1.7);scene.add(rim);
    const terrain=floor(scene),path=pathLine(scene),markers=arrows(scene);
    const groups=go2Model(scene,{xml:info.raw['go2.xml'].text,bodies:info.bodies},shapes);
    for(const g of groups)for(const part of g.children)part.castShadow=true;
    const cam=new T.PerspectiveCamera(35,1,.01,70);cam.up.set(0,0,1);
    const orbit=new OrbitControls(cam,canvas);
    orbit.enablePan=false;orbit.minDistance=.57;orbit.maxDistance=19;
    orbit.maxPolarAngle=Math.PI*.48;
    let manual=false,mode='track',lock=false,last,trail;
    const ray=new T.Vector3(),center=new T.Vector3();
    const draw=()=>{if(!lock&&last)renderer.render(scene,cam)};
    orbit.addEventListener('start',()=>{manual=true});
    orbit.addEventListener('change',draw);
    function render(frame,history,force=false){
      if(!frame||(!force&&frame===last))return;
      last=frame;trail=history;
      const {pose:p,field}=frame;
      terrain(field);path(history,frame.t);markers(frame);
      for(let i=1;i<groups.length;i++){
        const b=groups[i],q=3*groups.length+4*i;
        b.position.fromArray(p,3*i);
        b.quaternion.set(p[q+1],p[q+2],p[q+3],p[q]).normalize();
      }
      key.target.position.fromArray(p,3);key.position.set(p[3]-1.1,p[4]-2.4,4.9);
      if(manual)ray.copy(cam.position).sub(orbit.target);
      const fit=Math.max(1,1.25/cam.aspect);
      if(mode==='course'){
        center.set(3.5,0,.16);
        if(!manual)ray.set(.10,-.56,.84).multiplyScalar(Math.max(5,14/cam.aspect));
      }else if(mode==='top'){
        center.set(p[3]+.1,p[4]*.9,.12);
        if(!manual)ray.set(0,-.003,2.35).multiplyScalar(fit);
      }else{
        center.set(p[3]+.083,p[4]*.89,Math.max(.16,p[5]*.70));
        if(!manual)ray.set(.90,-1.29,.76).multiplyScalar(fit);
      }
      lock=true;orbit.target.copy(center);cam.position.copy(center).add(ray);orbit.update();lock=false;draw();
    }
    function resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
      render(last,trail,true);
    }
    const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
    signal.addEventListener('abort',()=>{
      last=trail=null;ro.disconnect();orbit.dispose();key.shadow.dispose();
      const disposables=new Set();
      scene.traverse(x=>{
        if(x.geometry)disposables.add(x.geometry);
        if(x.material){disposables.add(x.material);if(x.material.map)disposables.add(x.material.map)}
      });
      disposables.forEach(x=>x.dispose());renderer.dispose();renderer.forceContextLoss();
    },{once:true});
    return {render,camera(name){mode=name;manual=false;render(last,trail,true)}};
  };
}

// Side projection uses the same simulated joints when WebGL is unavailable.
function sideView(canvas,signal,info){
  const c=canvas.getContext('2d');canvas.dataset.engine='2d';
  let f;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!f)return;
    canvas.width=w*2;canvas.height=h*2;c.setTransform(2,0,0,2,0,0);
    c.fillStyle='#d5e0e4';c.fillRect(0,0,w,h);
    const p=f.pose,k=Math.min(w/1.75,h/.88);
    const at=(x,z)=>[w*.45+(x-p[3])*k,h*.70-z*k];
    const joint=i=>at(p[i*3],p[i*3+2]);
    function line(a,b,color,width){
      c.beginPath();c.moveTo(...a);c.lineTo(...b);
      c.strokeStyle=color;c.lineWidth=k*width;c.lineCap='round';c.stroke();
    }
    c.fillStyle='#99b1bc';c.fillRect(0,h*.70,w,h*.30);
    f.field.slabs.forEach(({pos,size,quat},i)=>{
      const q=new T.Quaternion(quat[1],quat[2],quat[3],quat[0]);
      c.beginPath();
      for(const sign of [-1,1]){
        const v=new T.Vector3(sign*size[0],p[4]-pos[1],size[2]).applyQuaternion(q);
        const [x,z]=at(pos[0]+v.x,pos[2]+v.z);
        if(sign===-1)c.moveTo(x,h*.80);
        c.lineTo(x,z);if(sign===1)c.lineTo(x,h*.80);
      }
      c.closePath();c.fillStyle=i%2?'#cb8234':'#3a6075';c.fill();
    });
    line(joint(2),joint(8),'#263848',.125);line(joint(2),joint(8),'#eef3f5',.084);
    for(const i of [5,11,2,8]){
      const q=3*info.bodies.length+4*(i+2);
      const foot=new T.Vector3(0,0,-.213).applyQuaternion(new T.Quaternion(p[q+1],p[q+2],p[q+3],p[q]));
      line(joint(i),joint(i+1),'#233348',.059);line(joint(i+1),joint(i+2),'#576b80',.045);
      line(joint(i+2),at(foot.x+p[3*(i+2)],foot.z+p[3*(i+2)+2]),'#122236',.031);
    }
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {flat:true,render(frame){f=frame;draw()},camera(){}};
}
