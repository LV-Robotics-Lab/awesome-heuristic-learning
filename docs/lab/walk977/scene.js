import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {asset} from './world.js';

function add(root,g,m){
  const node=new T.Mesh(g,m);root.add(node);return node;
}
function clean(scene){
  const resources=new Set();
  scene.traverse(node=>{
    for(const item of [node.geometry,node.material,node.material?.map])if(item)resources.add(item);
  });
  for(const x of resources)x.dispose();
}

function surfaces(info,[{blocks,surfaces},blob]){
  const reader=new DataView(blob.buffer,blob.byteOffset,blob.byteLength);
  const meshes=blocks.map(([offset,count,n,stride])=>{
    const pos=new Float32Array(3*count),normal=new Float32Array(3*count);
    const rgb=stride===12?new Float32Array(3*count):null;
    const color=new T.Color();
    let p=offset;
    for(let i=0;i<count;i++){
      for(let j=0;j<3;j++)pos[3*i+j]=reader.getInt16(p+2*j,true)/50000;
      for(let j=0;j<3;j++)normal[3*i+j]=reader.getInt8(p+6+j)/127;
      if(rgb)color.setRGB(reader.getUint8(p+9)/255,reader.getUint8(p+10)/255,
        reader.getUint8(p+11)/255,T.SRGBColorSpace).toArray(rgb,3*i);
      p+=stride;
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
    if(rgb)geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    geo.setIndex(new T.BufferAttribute(ix,1));
    geo.normalizeNormals();
    return geo;
  });
  const root=new T.Group();
  const groups=info.bodies.map(name=>{
    const g=new T.Group();g.name=name;root.add(g);return g;
  });
  for(const {body,mesh,rgb,pos,quat} of surfaces){
    const geom=meshes[mesh],color=new T.Color().setRGB(...rgb,T.SRGBColorSpace);
    const mat=new T.MeshStandardMaterial({color,vertexColors:!!geom.getAttribute('color'),metalness:.12,roughness:.6});
    const part=add(groups[body],geom,mat);
    part.position.fromArray(pos);
    part.quaternion.set(quat[1],quat[2],quat[3],quat[0]).normalize();
  }
  const move=s=>{
    for(let i=1;i<groups.length;i++){
      const b=groups[i],q=3*groups.length+i*4;
      b.position.fromArray(s.body,3*i);
      b.quaternion.set(s.body[q+1],s.body[q+2],s.body[q+3],s.body[q]).normalize();
    }
  };
  return {root,move};
}

function course(scene){
  const paper=document.createElement('canvas');paper.width=4096;paper.height=1024;
  const c=paper.getContext('2d');
  c.translate(512,512);c.scale(184,-184);
  c.fillStyle='#bacad1';c.fillRect(-3,-3,23,6);
  function rule(x,y,x2,y2,w,ink){
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=ink;c.lineWidth=w;c.stroke();
  }
  c.fillStyle='#e0e7e5';c.fillRect(-3,-1.03,23,2.06);
  for(let i=-11;i<80;i++){
    const major=i%4===0;
    rule(i/4,-3,i/4,3,major?.008:.005,major?'#b2c1c6':'#c5d2d3');
  }
  for(let j=-11;j<=11;j++)rule(-3,j/4,20,j/4,.005,'#c5d2d3');
  c.setLineDash([.095,.09]);rule(-2,0,20,0,.009,'#78989d');c.setLineDash([]);
  rule(0,-1,0,1,.019,'#187569');
  for(const s of [-1,1]){
    rule(-3,s,20,s,.036,'#fafffb');
    rule(-3,.96*s,20,.96*s,.014,'#33726f');
    for(let a=-20;a<=191;a++)
      rule(a/10,.94*s,a/10,(a%5?.907:.865)*s,.009,'#5c797c');
    for(let i=-2;i<=19;i++){
      c.save();c.translate(i,.75*s);c.scale(.01,-.01);
      c.fillStyle=i===0?'#066258':'#557280';c.textBaseline='middle';c.textAlign='center';
      c.font='bold 11px sans-serif';c.fillText(String(i)+' m',0,0);c.restore();
      for(let k=0;k<2;k++){
        const x=i+.46+k*.078;
        rule(x-.034,.68*s,x,.73*s,.013,'#89a5a6');
        rule(x-.034,.78*s,x,.73*s,.013,'#89a5a6');
      }
    }
  }
  const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const strip=add(scene,new T.PlaneGeometry(paper.width/184,paper.height/184),new T.MeshBasicMaterial({map:tex}));
  strip.position.x=(paper.width/2-512)/184;
  add(scene,new T.PlaneGeometry(100,100),new T.MeshBasicMaterial({color:0xbacbd1})).position.z=-.001;
}

function indicators(scene){
  const path=new T.BufferGeometry(),v=new T.BufferAttribute(new Float32Array(3*10010),3);
  path.setAttribute('position',v);path.setDrawRange(0,0);
  const line=new T.Line(path,new T.LineBasicMaterial({color:0x1678b1}));
  line.frustumCulled=false;scene.add(line);
  const mat=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false});
  const center=add(scene,new T.RingGeometry(.033,.046,32),mat(0x075585));
  const marks=[];
  const point=add(scene,new T.SphereGeometry(.018,12,8),mat(0xff7b27));
  const target=add(scene,new T.OctahedronGeometry(.024),mat(0xf15a08));
  const span=add(scene,new T.CylinderGeometry(.0035,.0035,1,10),mat(0xff7322));
  const u=new T.Vector3(0,1,0),temp=new T.Vector3();
  const push=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),.7,0xe9401a,.12,.09);scene.add(push);
  const paper=document.createElement('canvas');paper.width=paper.height=96;
  const c=paper.getContext('2d'),fade=c.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'#15253bbd');fade.addColorStop(.61,'#1b2f415d');fade.addColorStop(1,'#16324b00');
  c.fillStyle=fade;c.fillRect(0,0,96,96);
  const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;
  function shadow(){
    return add(scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
  }
  const base=shadow();
  let prior,used=0;
  return (s,trail,k,biped)=>{
    if(prior!==trail){prior=trail;used=0}
    if(used<trail.length){
      for(;used<trail.length;used++)v.setXYZ(used,trail[used][0],trail[used][1],.003);
      v.needsUpdate=true;
    }
    path.setDrawRange(0,s.path);
    const [x,y]=s.com;
    center.position.set(x,y,.0035);center.scale.setScalar(k);
    base.scale.set((biped?.56:.93)*k,.53*k,1);base.position.set(s.body[3],s.body[4],.001);
    base.material.opacity=.55;
    while(marks.length<s.contact.length){
      const ring=add(scene,new T.RingGeometry(.026,.035,24),mat(0x00826b,.92));
      const dot=add(scene,new T.SphereGeometry(.009,10,7),mat(0x4effd2,.86));
      // A marker remains legible through the sole at the measured point.
      ring.renderOrder=dot.renderOrder=2;
      ring.material.depthTest=dot.material.depthTest=false;
      marks.push([ring,dot,shadow()]);
    }
    marks.forEach(([r,d,t],i)=>{
      const p=s.contact[i];
      r.visible=d.visible=t.visible=!!p;
      if(!p)return;
      r.position.set(p[0],p[1],Math.max(.0025,p[2]+.002));r.scale.setScalar(k);
      d.position.fromArray(p);d.scale.setScalar(k);
      t.position.set(p[0],p[1],.0015);t.scale.set(.20*k,.14*k,1);
    });
    const foot=s.groups.point;
    point.visible=!!foot&&s.op==='point';
    span.visible=target.visible=point.visible&&foot[3];
    if(point.visible){
      point.position.fromArray(foot[1]);point.scale.setScalar(k);
      target.position.fromArray(foot[4]);target.scale.setScalar(k);
      span.position.lerpVectors(point.position,target.position,.5);
      temp.subVectors(target.position,point.position);
      span.scale.set(k,temp.length(),k);span.quaternion.setFromUnitVectors(u,temp.normalize());
    }
    push.visible=!!s.force;
    if(push.visible){
      const sign=Math.sign(s.force),length=(.44+.001*Math.min(240,Math.abs(s.force)))*k;
      push.position.set(s.body[3],s.body[4]-sign*(.12*k+length),s.body[5]+.055*k);
      push.setDirection(temp.set(0,sign,0));push.setLength(length,.12*k,.075*k);
    }
  };
}

export function sceneView(canvas,signal){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)return skeleton(canvas,signal);
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
  canvas.dataset.engine='webgl2';renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  const scene=new T.Scene();
  scene.background=new T.Color(0xdce7e9);
  scene.fog=new T.FogExp2(0xdbe8ed,.061);
  const sky=new T.HemisphereLight(0xf2faff,0xe4dbd1,1.65);sky.position.z=4;scene.add(sky);
  const sun=new T.DirectionalLight(0xfff0db,2.45);sun.position.set(3,-4,6);scene.add(sun);
  const rim=new T.DirectionalLight(0xb8dcfa,1.34);rim.position.set(-1,3,3);scene.add(rim);
  const cam=new T.PerspectiveCamera(36,1,.015,65);cam.up.set(0,0,1);
  const controls=new OrbitControls(cam,canvas);
  controls.enablePan=false;controls.minDistance=.32;controls.maxDistance=9;
  controls.maxPolarAngle=Math.PI*.485;
  course(scene);
  const show=indicators(scene);
  const ray=new T.Vector3(),aim=new T.Vector3();
  let manual=false,mode='track',busy=false,last,history,mesh,robot,info,biped,k;
  const draw=()=>{if(!busy&&last)renderer.render(scene,cam)};
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',draw);
  function render(s,trail){
    if(!s||!mesh)return;
    last=s;history=trail;
    mesh.move(s);show(s,trail,k,biped);
    const b=s.body,h=info.height;
    const wide=Math.max(1,1.48/cam.aspect);
    const distance=h*(biped?4.2:3.9)+.36;
    aim.set(b[3]+.05,b[4],biped?Math.max(h*.49,b[5]*.93):Math.max(h*.5,b[5]*.69));
    if(manual)ray.copy(cam.position).sub(controls.target);
    else if(mode==='top'){
      aim.z=0;
      ray.set(0,-.001,(biped?2.55:distance)*wide);
    }else if(mode==='side'){
      ray.set(0,-1,.125).normalize().multiplyScalar(distance*(biped?1:wide));
    }else if(mode==='feet'){
      aim.set(b[3]+.016,b[4],.12*k);
      ray.set(.46,-.92,.22).normalize().multiplyScalar((biped?1.4:1.18)*k*wide);
    }else{
      ray.set(.65,-1,biped?.30:.53).normalize().multiplyScalar(distance*(biped?1:wide));
    }
    busy=true;controls.target.copy(aim);cam.position.copy(aim).add(ray);
    controls.update();busy=false;draw();
    canvas.dataset.tick=s.steps;
  }
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h){
      renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();render(last,history);
    }
  }
  const ro=new ResizeObserver(size);ro.observe(canvas);size();
  signal.addEventListener('abort',()=>{
    last=null;ro.disconnect();controls.dispose();clean(scene);renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  async function load(key,init,spec){
    if(robot!==key){
      const source=await asset(key,'visual',spec.visual,signal);
      signal.throwIfAborted();
      if(mesh){scene.remove(mesh.root);clean(mesh.root)}
      mesh=surfaces(init,source);scene.add(mesh.root);
      robot=key;manual=false;
    }
    canvas.dataset.model=key;
    biped=init.nv>18;k=biped?1.55:Math.max(.9,init.height/.31);info=init;
    last=null;
  }
  return {load,render,camera(name){mode=name;manual=false;render(last,history)}};
}

// The software fallback projects the same live MuJoCo body tree and contacts.
function skeleton(canvas,signal){
  canvas.dataset.engine='kinematics';
  const ctx=canvas.getContext('2d');
  let init,current,view='side';
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!current)return;
    canvas.width=w*2;canvas.height=h*2;ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle='#dce5e7';ctx.fillRect(0,0,w,h);
    const s=current,b=s.body,top=view==='top',zoom=view==='feet';
    const size=(init.nv>18?1.65:2.1)*init.height;
    const k=Math.min(w/Math.max(1.15,1.42*size),h/(1.38*size))*(zoom?1.55:1);
    const at=(x,y,z)=>[w/2+(x-b[3])*k,top?h/2-(y-b[4])*k:h*.82-z*k];
    const xy=i=>at(b[3*i],b[3*i+1],b[3*i+2]);
    function line(a,c,color,width){
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...c);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
    }
    function dot(xy,r,ink){
      ctx.beginPath();ctx.arc(...xy,r,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
    }
    line(at(-30,0,0),at(30,0,0),'#98b0b7',2);
    init.parents.forEach((j,i)=>{
      if(!j)return;
      line(xy(j),xy(i),'#263b4b',Math.max(6,k*.045));
      line(xy(j),xy(i),'#8ba3ae',Math.max(3,k*.024));
      dot(xy(i),4,'#223343');
    });
    for(const p of s.contact)dot(at(...p),5,'#00866a');
    dot(at(...s.com),4,'#125ea5');
    if(s.op==='point'&&s.groups.point[3])line(at(...s.groups.point[1]),at(...s.groups.point[4]),'#df5a18',3);
    canvas.dataset.tick=s.steps;
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {
    async load(k,info){init=info;current=null;canvas.dataset.model=k},
    render(s){current=s;draw()},camera(name){view=name;draw()}
  };
}
