import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const V=T.Vector3,PI=Math.PI,Z=new V(0,0,1),Y=new V(0,1,0),vec=p=>new V().fromArray(p);

function field(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const g=canvas.getContext('2d');
  g.fillStyle='#283641';g.fillRect(0,0,1024,1024);
  for(let i=0;i<1024;i+=64){
    g.fillStyle=i%256?'#303f4c':'#465463';
    g.fillRect(i,0,2,1024);g.fillRect(0,i,1024,2);
    if(i%256===0)for(let j=0;j<1024;j+=256){
      g.fillStyle='#78949e';
      g.fillRect(i-7,j,16,2);g.fillRect(i,j-7,2,16);
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(16,10);
  return map;
}
function label(num){
  const paper=document.createElement('canvas');
  paper.width=256;paper.height=128;
  const ctx=paper.getContext('2d');
  ctx.fillStyle='#10202c';ctx.beginPath();ctx.roundRect(0,0,256,128,18);ctx.fill();
  ctx.lineWidth=6;ctx.strokeStyle='#b9dbd7';ctx.stroke();
  ctx.font='bold 101px monospace';ctx.textAlign='center';ctx.fillStyle='#f7fbf6';
  ctx.fillText(String(num).padStart(2,'0'),128,100);
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;
  const out=new T.Sprite(new T.SpriteMaterial({map,transparent:true}));
  out.scale.set(.81,.405,1);
  return out;
}

function arena(scene){
  scene.background=new T.Color('#1a2836');
  scene.fog=new T.FogExp2('#283a48',.033);
  const sky=new T.HemisphereLight(0xe0f6ff,0x98a5c0,1.65);
  sky.position.set(0,0,10);
  const sun=new T.DirectionalLight(0xfff5df,2.12);
  sun.position.set(9,1,15);
  const rim=new T.DirectionalLight(0xa5e2ff,1.55);rim.position.set(-10,-6,2);
  scene.add(sky,sun,rim);
  const floor=new T.Mesh(new T.PlaneGeometry(128,80),new T.MeshStandardMaterial({map:field(),roughness:.85}));
  floor.position.x=44;scene.add(floor);
  const bars=[];
  function bar(x,y,z,sx,sy,sz,color){bars.push([new V(x,y,z),new V(sx,sy,sz),color])}
  for(const side of [-1,1]){
    const y=side*17;
    bar(41,y,6,118,.2,12,'#1a2735');
    for(const z of [.1,1.05,7.3])bar(41,y-side*.15,z,118,.08,.13,z===7.3?'#d8f2fd':'#8294a1');
    for(let x=-12;x<100;x+=5){
      bar(x,y-side*.1,4,.16,.3,8,'#385160');
      bar(x+2.5,y-side*.16,4,3.8,.03,2.6,'#273950');
      bar(x+2,y-side*.24,.92,1.2,.02,.18,'#ff9058');
      bar(x,side*9,8,3,.35,.05,'#e8f5f9');
      bar(x,side*9.4,8,3,.07,.06,'#87aaad');
    }
    for(const z of [.01,.03]){
      bar(41,y*.73+z*8*side,z,118,z*3,z,'#c2cdd5');
    }
  }
  for(let x=-12;x<100;x+=10)bar(x,0,8.3,.24,34,.2,'#364758');
  for(let x=-8;x<100;x+=2)for(const y of [-8,8])bar(x,y,.012,.8,.055,.02,'#61aead');
  bar(41,0,9,118,34,.1,'#16222f');
  const inst=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),bars.length);
  const helper=new T.Object3D();
  bars.forEach(([p,s,c],i)=>{
    helper.position.copy(p);helper.scale.copy(s);helper.updateMatrix();
    inst.setMatrixAt(i,helper.matrix);inst.setColorAt(i,new T.Color(c));
  });
  scene.add(inst);
}
function quad(data){
  const root=new T.Group(),props=[],lights=[];
  const mat=(color,metalness=.16)=>new T.MeshStandardMaterial({color,metalness,roughness:.34});
  const carbon=mat('#19232c'),white=mat('#eaf5f9'),copper=mat('#f66828'),metal=mat('#8297a1',.57);
  const add=(shape,m,x,y,z)=>{
    const mesh=new T.Mesh(shape,m);
    mesh.position.set(x,y,z);root.add(mesh);return mesh;
  };
  const box=(m,x,y,z,a,b,c)=>add(new T.BoxGeometry(a,b,c),m,x,y,z);
  const can=(m,x,y,z,r,h)=>{const obj=add(new T.CylinderGeometry(r,r,h,20),m,x,y,z);obj.rotation.x=PI/2;return obj};
  box(carbon,0,0,.002,.147,.052,.038);
  box(white,.014,0,.027,.109,.059,.019);
  box(copper,-.016,0,.044,.085,.047,.018);
  box(carbon,-.01,0,.045,.015,.051,.02);
  box(copper,.067,0,.005,.018,.055,.051);
  const eye=can(carbon,.08,0,.009,.015,.015);eye.rotation.set(0,PI/2-.26,0);
  box(new T.MeshBasicMaterial({color:'#ff7a3b'}),-.075,0,.005,.004,.044,.012);
  for(const side of [-1,1]){
    box(carbon,-.019,.029*side,-.021,.105,.005,.01);
    box(white,-.071,.018*side,.038,.003,.003,.048).rotation.y=-.28;
  }
  const disc=new T.CylinderGeometry(data.radius,data.radius,.001,56);
  for(const [x,y,z] of data.motors){
    const accent=x<0?copper:white,color=x<0?'#ff793e':'#5ce1dd';
    box(carbon,x/2,y/2,-.007,.114,.017,.01).rotation.z=Math.atan2(y,x);
    box(accent,x*.76,y*.76,-.001,.024,.019,.005).rotation.z=Math.atan2(y,x);
    can(metal,x,y,-.004,.016,.02);can(carbon,x,y,.008,.014,.01);
    can(accent,x,y,.013,.014,.004);
    can(metal,x,y,z+.002,.005,.009);
    const rot=new T.Group();rot.position.set(x,y,z);root.add(rot);
    const rotor=new T.Mesh(disc,new T.MeshBasicMaterial({color,transparent:true,opacity:.21,depthWrite:false}));
    rotor.rotation.x=PI/2;root.add(rotor);rotor.position.set(x,y,z);
    const ring=new T.Mesh(new T.RingGeometry(data.radius-.0015,data.radius,60),new T.MeshBasicMaterial({color,
      side:T.DoubleSide,transparent:true,opacity:.66,depthWrite:false}));
    ring.position.copy(rot.position);root.add(ring);
    const blades=new T.MeshBasicMaterial({color,transparent:true,opacity:.48,depthWrite:false});
    for(let i=0;i<3;i++){
      const angle=2*PI*i/3,b=new T.Mesh(new T.SphereGeometry(1,8,6),blades);
      b.scale.set(.03,.006,.001);b.position.set(.033*Math.cos(angle),.033*Math.sin(angle),0);
      b.rotation.z=angle;rot.add(b);
    }
    props.push(rot);lights.push(rotor.material);
  }
  // The semi-transparent discs indicate swept volume. Blade phase is illustrative.
  return {root,props,lights};
}

function arch(g,i,colors){
  const root=new T.Group(),p=vec(g.p),points=g.points.map(vec);
  const material=new T.MeshStandardMaterial({color:'#f4f7dd',emissive:'#829477',emissiveIntensity:.55,
    transparent:true,roughness:.45});
  const stroke=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),material,points.length);
  const connector=new T.InstancedMesh(new T.SphereGeometry(g.tube,12,8),material,points.length);
  const obj=new T.Object3D();
  points.forEach((a,k)=>{
    const b=points[(k+1)%points.length],d=b.clone().sub(a);
    obj.position.lerpVectors(a,b,.5);obj.scale.set(g.tube,d.length(),g.tube);
    obj.quaternion.setFromUnitVectors(Y,d.normalize());obj.updateMatrix();
    stroke.setMatrixAt(k,obj.matrix);connector.setMatrixAt(k,new T.Matrix4().makeTranslation(a.x,a.y,a.z));
  });
  root.add(stroke,connector);
  const marks=[];
  g.lights.forEach((pos,k)=>{
    const color=new T.Color().setRGB(...colors[k].map(v=>v/255),T.SRGBColorSpace);
    const material=new T.MeshBasicMaterial({color,transparent:true});
    const l=new T.Mesh(new T.SphereGeometry(Math.max(.055,1.22*g.tube),16,12),material);
    l.position.fromArray(pos);
    root.add(l);marks.push(material);
  });
  const id=label(i+1);
  id.position.set(...g.p);id.position.z=Math.max(...points.map(x=>x.z))+.39;root.add(id);
  const base=new T.Mesh(new T.RingGeometry(.36,.39,64),new T.MeshBasicMaterial({color:'#63afb7'}));
  base.position.set(p.x,p.y,.024);root.add(base);
  const pin=new T.Line(new T.BufferGeometry().setFromPoints([base.position,points.reduce((a,b)=>a.z<b.z?a:b)]),
    new T.LineDashedMaterial({color:'#67afbf',dashSize:.12,gapSize:.12,opacity:.6,transparent:true}));
  pin.computeLineDistances();root.add(pin);
  return {root,p,material,id,marks,base,pin};
}
function path(color,opacity,max){
  const geo=new T.BufferGeometry(),values=new T.BufferAttribute(new Float32Array(max*3),3);
  geo.setAttribute('position',values);
  const line=new T.Line(geo,new T.LineBasicMaterial({color,opacity,transparent:true,depthWrite:false}));
  line.frustumCulled=false;
  return {line,write(arr){
    geo.setDrawRange(0,arr.length);
    for(let i=0;i<arr.length;i++)values.setXYZ(i,...arr[i]);
    values.needsUpdate=true;
  }};
}
function dispose(root){
  const done=new Set();
  root.traverse(o=>{
    const m=o.material;
    for(const thing of [o.geometry,m,m?.map,o.isInstancedMesh?o:null]){
      if(thing&&!done.has(thing)){done.add(thing);thing.dispose()}
    }
  });
}
export function createScene(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power',alpha:false});
  const scene=new T.Scene();
  const cam=new T.PerspectiveCamera(52,1,.025,115);cam.up.copy(Z);
  const ctrl=new OrbitControls(cam,canvas);
  ctrl.minDistance=.26;ctrl.maxDistance=18;ctrl.enablePan=false;ctrl.maxPolarAngle=PI*.64;
  ctrl.enabled=false;
  const redraw=()=>renderer.render(scene,cam);
  ctrl.addEventListener('change',redraw);
  arena(scene);
  const plan=path(0xffad67,.95,21),wake=path(0x66f2ed,.7,162);
  const shadow=new T.Mesh(new T.CircleGeometry(.25,48),new T.MeshBasicMaterial({color:0,transparent:true,opacity:.38}));
  scene.add(plan.line,wake.line,shadow);
  let craft,gates=[],flight,last=null;
  const ro=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    if(last)paint(...last);
  });
  ro.observe(canvas);
  function attach(run){
    last=null;flight=run;
    for(const {root} of [...gates,...(craft?[craft]:[])]){
      root.removeFromParent();dispose(root);
    }
    craft=quad(run);scene.add(craft.root);
    gates=run.gates.map((g,i)=>arch(g,i,run.colors));
    for(const g of gates)scene.add(g.root);
    ctrl.enabled=false;
  }
  function paint(ms,mode,refs,pose){
    last=[ms,mode,refs,pose];
    if(!craft)return;
    const {root,props,lights}=craft;
    root.position.fromArray(pose.p);root.quaternion.fromArray(pose.q);
    const at=root.position;
    shadow.position.set(at.x,at.y,.019);shadow.scale.setScalar(.8+.18*at.z);
    for(let i=0;i<4;i++){
      props[i].rotation.z=pose.t*34*(i%2?1:-1);
      lights[i].opacity=.08+.42*pose.motors[i];
    }
    const heading=new V(1,0,0).applyQuaternion(root.quaternion);
    heading.z=0;heading.normalize();
    const side=new V().crossVectors(Z,heading);
    const span=cam.aspect<1.12?1.12:.82;
    if(mode==='orbit'){
      if(!ctrl.enabled)cam.position.copy(at).addScaledVector(heading,-.67).addScaledVector(side,.54).addScaledVector(Z,.32);
      else cam.position.add(at).sub(ctrl.target);
      ctrl.enabled=true;ctrl.target.copy(at);ctrl.update();
    }else{
      ctrl.enabled=false;
      if(mode==='side'){
        cam.position.copy(at).addScaledVector(side,-2.3*span).addScaledVector(Z,.65);
        cam.lookAt(at.clone().addScaledVector(heading,.44));
      }else if(mode==='above'){
        cam.position.copy(at).addScaledVector(Z,8.9*span).addScaledVector(heading,-2.6*span);
        cam.lookAt(at.clone().addScaledVector(heading,2.3));
      }else{
        cam.position.copy(at).addScaledVector(heading,-1.02*span).addScaledVector(Z,.38*span);
        cam.lookAt(at.clone().addScaledVector(heading,.97).addScaledVector(Z,.11));
      }
    }
    for(const [j,g] of gates.entries()){
      const past=j<pose.passed,aim=j===pose.passed;
      const clip=mode==='chase'&&past&&g.p.distanceTo(at)<2.3;
      g.material.opacity=clip?.09:1;
      g.material.depthWrite=!clip;
      g.material.color.set(past?'#6dddc0':aim?'#f6ffae':'#add3da');
      g.material.emissive.set(past?'#2b927d':aim?'#d0cb32':'#37526a');
      g.id.visible=!clip&&j>=pose.passed&&j<=pose.passed+3&&g.p.distanceTo(cam.position)>2.3;
      g.pin.visible=g.base.visible=!past;
      for(const l of g.marks){l.opacity=clip?.1:1;l.depthWrite=!clip}
    }
    const trail=[];
    for(let i=ms-800;i<ms;i+=5)if(i>0)trail.push(flight.poses[i-1].p);
    trail.push(pose.p);
    plan.write(refs);wake.write(trail);redraw();
  }
  signal.addEventListener('abort',()=>{
    ro.disconnect();ctrl.dispose();dispose(scene);renderer.dispose();
    flight=last=craft=null;gates=[];
  },{once:true});
  return {attach,paint};
}
