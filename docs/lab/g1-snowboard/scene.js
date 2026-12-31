import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const zAxis=new T.Vector3(0,0,1);
const tint=(v)=>new T.Color().setRGB(v[0],v[1],v[2],T.SRGBColorSpace);
const material=(color,roughness=.7,metalness=.03)=>new T.MeshStandardMaterial({color,roughness,metalness});
function geometry(group,geo,mat,x=0,y=0,z=0){
  const object=new T.Mesh(geo,mat);object.position.set(x,y,z);group.add(object);return object;
}
function box(group,x,y,z,a,b,c,mat){
  return geometry(group,new T.BoxGeometry(a,b,c),mat,x,y,z);
}
function snowTexture(){
  const c=document.createElement('canvas');c.width=c.height=384;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#ebf2f9';ctx.fillRect(0,0,384,384);
  ctx.strokeStyle='rgba(144,172,204,.11)';ctx.lineWidth=1;
  for(let j=0;j<384;j+=6){ctx.beginPath();ctx.moveTo(j,0);ctx.lineTo(j,384);ctx.stroke()}
  ctx.fillStyle='rgba(159,190,212,.21)';ctx.fillRect(0,0,1,384);ctx.fillRect(0,0,384,2);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=2;
  return tex;
}
function snow(scene,length,name){
  const group=new T.Group();group.name=name;scene.add(group);
  const tex=snowTexture();tex.repeat.set(26/3,length/3);
  const mat=material(0xffffff,.97);mat.map=tex;
  const block=box(group,0,0,-.4,26,length,.8,mat);
  block.receiveShadow=true;
  const ice=material(0xadd2ee),rail=material(0x327c98),red=material(0xf36e45);
  const end=(name==='lip'?1:-1)*length/2;
  box(group,0,end,0,26,.14,.005,rail);
  for(const s of [-1,1]){
    box(group,s*4.1,0,.002,.055,length,.003,ice);
    box(group,s*11.8,0,.002,.17,length,.003,rail);
    for(let n=0;n<length-1;n+=6){
      const y=end-Math.sign(end)*(n+.14);
      box(group,s*5.4,y,.003,1,.065,.004,ice);
      box(group,s*10.9,y,.62,.07,.07,1.24,rail);
      box(group,s*10.9,y,1.27,.08,.08,.24,red);
      if(n%12===0)box(group,s*11.21,y,1.12,.57,.035,.38,red);
    }
  }
  return group;
}
function alpine(scene){
  const colors=[0x517e9e,0x96bbce,0xd7e8ef];
  for(let layer=0;layer<3;layer++){
    const verts=[],indices=[],n=128,radius=84+35*layer;
    for(let i=0;i<=n;i++){
      const a=i*Math.PI*2/n;
      const x=radius*Math.cos(a),y=radius*Math.sin(a)+16;
      const r=5+layer*18+Math.sin(5*a+layer)*8+Math.sin(a*11+layer)*4+Math.cos(a*23)*4+Math.cos(a*34)*3;
      const top=r-(y-16)*.25;
      verts.push(x,y,top,x*.88,y*.88,-92);
      if(i<n)indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
    }
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(verts,3));shape.setIndex(indices);
    // Distant silhouettes form a backdrop, even at maximum orbit distance.
    geometry(scene,shape,new T.MeshBasicMaterial({color:colors[layer],side:T.BackSide,
      depthWrite:false,depthTest:false})).renderOrder=-2-layer;
  }
  const skyGeo=new T.SphereGeometry(235,40,22);
  const pos=skyGeo.attributes.position,cols=[];
  for(let i=0;i<pos.count;i++){
    const c=new T.Color(0xe7f4fe).lerp(new T.Color(0x2476b5),T.MathUtils.clamp(pos.getZ(i)/125,0,1));
    cols.push(c.r,c.g,c.b);
  }
  skyGeo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  geometry(scene,skyGeo,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true,fog:false,depthWrite:false,depthTest:false})).renderOrder=-5;
}
// Only the lip and runout have physical surfaces. The surrounding banks,
// trees and distant peaks stay out of MuJoCo and out of the controller.
function banks(scene,grade,offset){
  const hills=[];
  const shape=new T.ConeGeometry(1,1,8).rotateX(Math.PI/2);
  const bark=new T.CylinderGeometry(.1,.14,1,6).rotateX(Math.PI/2);
  const green=material(0x21475c,.95),frost=material(0xa9c7db,.98),ground=material(0xa9cadc,.93);
  ground.side=T.DoubleSide;ground.flatShading=true;
  for(const side of [-1,1]){
    const group=new T.Group();scene.add(group);hills.push(group);
    const z=(x,y)=>{
      const floor=y<0?0:y<15.5?y*(offset/15.5-grade):offset-grade*y;
      const r=x-13;
      const wave=Math.sin(y*.32+.04*x)*.45+Math.cos(y*.17+side*.9)*.4+Math.sin(x*.9-y*.31)*.3;
      return floor-.65+Math.min(1,r/6)*wave+r*(.1+.15*Math.sin(.14*y+.1*x));
    };
    const verts=[],faces=[],ns=68,nx=12;
    for(let i=0;i<=ns;i++){
      const y=-45+i*2.5;
      for(let j=0;j<=nx;j++){
        const x=13.04+j*2+.26*j*j;
        verts.push(side*x,y,z(x,y));
        if(i&&j){
          const a=i*(nx+1)+j;
          faces.push(a-1,a,a-nx-1,a-nx-1,a-nx-2,a-1);
        }
      }
    }
    // Recessed rock face beyond the edges of the two measured surfaces.
    for(let i=0;i<=ns;i++){
      const a=i*(nx+1),b=verts.length/3;
      verts.push(verts[3*a],verts[3*a+1],verts[3*a+2]-8);
      if(i)faces.push(a,b,b-1,a,b-1,a-nx-1);
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    mesh.setIndex(faces);mesh.computeVertexNormals();
    geometry(group,mesh,ground);
    const total=114,xf=new T.Matrix4();
    const logs=new T.InstancedMesh(bark,green,total);
    const tips=new T.InstancedMesh(shape,green,total*3);
    const tops=new T.InstancedMesh(shape,frost,total*3);
    group.add(logs,tips,tops);
    for(let i=0;i<total;i++){
      const x=16.6+22*Math.abs(Math.sin(22.319*i+.91*side)),y=i-26+2*Math.cos(i*17.3);
      const h=z(x,y),s=1+.33*Math.cos(3.566*i+.4*side);
      xf.makeScale(s,s,3.8*s);xf.setPosition(side*x,y,h+.85*s);logs.setMatrixAt(i,xf);
      for(let j=0;j<3;j++){
        const a=s*(1.09-.2*j),c=s*(2.17-.14*j),b=h+(1.3+.91*j)*s;
        xf.makeScale(a,a,c);xf.setPosition(side*x,y,b);tips.setMatrixAt(i*3+j,xf);
        xf.makeScale(a*.9,a*.9,c*.87);xf.setPosition(side*x,y,b+.17*s);tops.setMatrixAt(i*3+j,xf);
      }
    }
  }
  return hills;
}
function trajectory(scene){
  const vertices=new T.BufferAttribute(new Float32Array(256*3),3);
  const path=new T.BufferGeometry();path.setAttribute('position',vertices);
  const line=new T.Line(path,new T.LineBasicMaterial({color:0xd54324,fog:false,depthTest:false,depthWrite:false,transparent:true}));
  line.frustumCulled=false;line.renderOrder=1;scene.add(line);
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d');
  for(const [color,r,w] of [['#122e40',36,10],['#fff',36,6],['#f8612c',30,5]]){
    g.beginPath();g.arc(48,48,r,0,2*Math.PI);g.strokeStyle=color;g.lineWidth=w;g.stroke();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const mark=new T.Sprite(new T.SpriteMaterial({map,transparent:true,fog:false,depthTest:false,depthWrite:false}));
  mark.renderOrder=2;scene.add(mark);
  return (show,samples,e,pos,scale)=>{
    line.visible=mark.visible=show;
    if(!show)return;
    let i=0;
    for(const sample of samples){
      if(sample[0]>e.tick)break;
      vertices.setXYZ(i++,sample[1],sample[2],sample[3]);
    }
    vertices.needsUpdate=true;path.setDrawRange(0,i);
    mark.position.copy(pos);mark.scale.setScalar(scale);
  };
}
function robot(scene,model){
  const actor=model.bodies.map(name=>{
    const g=new T.Group();g.name=name;scene.add(g);return g;
  });
  const deck=model.bodies.indexOf('board');
  const paints=new Map();
  for(const {body,name,type,pos,quat,size,rgba,vertices,faces} of model.entries){
    let shape;
    if(type===7){
      shape=new T.BufferGeometry();
      shape.setAttribute('position',new T.BufferAttribute(vertices,3));
      shape.setIndex(new T.BufferAttribute(faces,1));
      shape.computeVertexNormals();shape.computeBoundingSphere();
    }else if(type===6)shape=new T.BoxGeometry(...size.map(v=>v*2));
    else throw Error('Unexpected display geometry');
    const dark=rgba[0]<.45;
    const key=body===deck?rgba.join(','):dark?'graphite':'porcelain';
    if(!paints.has(key)){
      const color=body===deck?tint(rgba):dark?0x24303d:0xd8dfe4;
      paints.set(key,material(color,dark ? .39 : .33,dark ? .38 : .23));
    }
    const mesh=geometry(actor[body],shape,paints.get(key),...pos);
    mesh.name=name;mesh.quaternion.set(quat[1],quat[2],quat[3],quat[0]);
  }
  return actor;
}
function shadowTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#142c49c7');g.addColorStop(.6,'#193b5b55');g.addColorStop(1,'#122e4900');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}
function dispose(group){
  const parts=new Set();
  group.traverse(o=>{
    if(o.geometry)parts.add(o.geometry);
    if(o.material){parts.add(o.material);if(o.material.map)parts.add(o.material.map)}
    if(o.isInstancedMesh)parts.add(o);
  });
  for(const item of parts)item.dispose();
}
function course(c){
  const grade=Math.tan(c.slope*Math.PI/180);
  return {grade,offset:5.52+(grade-.7)*15.5};
}

export function stage(canvas,model,signal){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
  if(!gl)return skeleton(canvas,model,signal);
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:false});
  canvas.dataset.engine='webgl2';
  renderer.setPixelRatio(Math.min(1.7,devicePixelRatio||1));
  const scene=new T.Scene();
  scene.background=new T.Color(0xc5dce9);
  scene.fog=new T.FogExp2(0xddeef7,.008);
  const ambient=new T.HemisphereLight(0xf2fcff,0xc3cedc,1.42);
  ambient.position.set(0,0,20);scene.add(ambient);
  const key=new T.DirectionalLight(0xfff1da,2.0);key.position.set(4,-4,8);scene.add(key);
  const edge=new T.DirectionalLight(0xc2e9ff,1.35);edge.position.set(-3,2,5);scene.add(edge);
  const peaks=new T.Group();scene.add(peaks);alpine(peaks);
  const actor=robot(scene,model),deck=actor[model.bodies.indexOf('board')];
  const lip=snow(scene,24,'lip');lip.position.y=-12;
  const shadow=geometry(scene,new T.PlaneGeometry(1.05,2.2),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:shadowTexture(),side:T.DoubleSide}));
  const plot=trajectory(scene);
  let hill,grade,offset,slope,skirts=[],trail=[];
  const cam=new T.PerspectiveCamera(40,1,.026,310);cam.up.copy(zAxis);
  const controls=new OrbitControls(cam,canvas);
  controls.enablePan=false;controls.minDistance=1.6;controls.maxDistance=210;
  controls.maxPolarAngle=Math.PI*.68;
  const point=new T.Vector3(),ray=new T.Vector3();
  let preset='track',manual=false,current,config,busy=false;
  const draw=()=>{if(!busy&&current)renderer.render(scene,cam)};
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',draw);
  function render(e,c,history=trail){
    current=e;config=c;trail=history;
    if(!e){renderer.clear();return}
    if(c.slope!==slope){
      if(hill){scene.remove(hill);dispose(hill)}
      slope=c.slope;
      ({grade,offset}=course(c));
      for(const s of skirts){scene.remove(s);dispose(s)}
      skirts=banks(scene,grade,offset);
      hill=snow(scene,(74-15.5)*Math.hypot(1,grade),'runout');
      hill.rotation.x=-Math.atan(grade);
      hill.position.set(0,44.75,offset-44.75*grade);
    }
    const data=e.bodies;
    for(let i=0;i<actor.length;i++){
      const body=actor[i],q=actor.length*3+4*i;
      body.position.fromArray(data,3*i);
      body.quaternion.set(data[q+1],data[q+2],data[q+3],data[q]);
    }
    const b=deck.position;
    const ground=b.y<=0?0:b.y>=15.5?offset-grade*b.y:NaN;
    shadow.visible=Number.isFinite(ground)&&b.z-ground<2.2;
    if(shadow.visible){
      shadow.position.set(b.x,b.y,ground+.01);
      shadow.rotation.set(b.y>0?-Math.atan(grade):0,0,e.yaw);
      shadow.material.opacity=T.MathUtils.clamp(.79-(b.z-ground)*.35,.09,.75);
    }
    point.copy(b).lerp(actor[1].position,.62);
    point.z+=.09;
    if(preset==='wide')point.set(0,31,(offset-71*grade)/2);
    const s=Math.max(1,1.12/cam.aspect);
    if(manual)ray.copy(cam.position).sub(controls.target);
    else if(preset==='track')ray.set(2.86,1.4,.97).multiplyScalar(s);
    else if(preset==='along')ray.set(-1.7,-3.5,1.9).multiplyScalar(s);
    else if(preset==='side')ray.set(4.5,.1,.67).multiplyScalar(s);
    else ray.set(100,-1,33).multiplyScalar(Math.max(1,1.37/cam.aspect));
    busy=true;
    controls.target.copy(point);cam.position.copy(point).add(ray);controls.update();
    for(const bank of skirts)bank.visible=preset!=='wide';
    scene.fog.density=preset==='wide' ? .0034 : .008;
    if(preset==='wide')peaks.position.copy(cam.position).addScaledVector(zAxis,-25);
    else peaks.position.set(0,0,0);
    plot(preset==='wide',trail,e,b,cam.position.distanceTo(b)*16/Math.max(1,canvas.clientHeight));
    busy=false;draw();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);
    render(current,config);
  }
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  signal.addEventListener('abort',()=>{
    ro.disconnect();controls.dispose();dispose(scene);renderer.dispose();renderer.forceContextLoss();
    current=null;
  },{once:true});
  return {render,camera(name){preset=name;manual=false;render(current,config)}};
}

// Projection of the measured kinematic tree for devices without WebGL 2.
function skeleton(canvas,model,signal){
  canvas.dataset.engine='kinematics';
  const ctx=canvas.getContext('2d');
  let e,c;
  const head=model.bodies.indexOf('head_link');
  const center=new T.Vector3(...model.entries.find(g=>g.body===head).pos);
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    canvas.width=2*w;canvas.height=2*h;ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle='#a3cee3';ctx.fillRect(0,0,w,h);if(!e)return;
    const v=e.bodies,y=e.q[37],z=(e.q[38]+e.q[2])/2+.1;
    const k=Math.min(h/2.9,w/4.2);
    const {grade,offset}=course(c);
    const at=(u,t)=>[w*.5+k*(u-y),h*.5-k*(t-z)];
    const p=i=>at(v[3*i+1],v[3*i+2]);
    const line=(a,b,color,size)=>{
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineCap='round';ctx.lineWidth=size*k;
      ctx.strokeStyle=color;ctx.stroke();
    };
    line(at(-24,0),at(0,0),'white',.09);
    line(at(15.5,offset-grade*15.5),at(74,offset-grade*74),'white',.09);
    for(const [i,parent] of model.parents.entries())if(parent>0){
      line(p(parent),p(i),'#1d344a',.085);line(p(parent),p(i),'#edf4f9',.044);
    }
    const [qw,qx,qy,qz]=e.q.slice(39),u=.82*(1-2*(qx*qx+qz*qz)),vZ=.82*2*(qy*qz+qw*qx);
    line(at(y-u,e.q[38]-vZ),at(y+u,e.q[38]+vZ),'#12343e',.05);
    const offsetHead=model.bodies.length*3+4*head;
    const cap=center.clone().applyQuaternion(new T.Quaternion(v[offsetHead+1],v[offsetHead+2],v[offsetHead+3],v[offsetHead]));
    const top=at(v[3*head+1]+cap.y,v[3*head+2]+cap.z);
    line(p(head),top,'#1d344a',.077);
    ctx.beginPath();ctx.arc(...top,.094*k,0,Math.PI*2);ctx.fillStyle='#122739';ctx.fill();
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {render(state,config){e=state;c=config;draw()},camera(){}};
}
