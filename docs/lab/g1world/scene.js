import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const V=(...p)=>new T.Vector3(...p);
function background(){
  const c=document.createElement('canvas');
  c.width=8;c.height=512;
  const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,c.height);
  g.addColorStop(0,'#25434f');g.addColorStop(.55,'#7d9c9a');g.addColorStop(1,'#35565f');
  ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);
  const b=new T.CanvasTexture(c);b.colorSpace=T.SRGBColorSpace;return b;
}

// One display mesh per original asset. The physics engine always uses the full
// resolution vertices. Merge fine tessellation in the view only.
function surface(model,i){
  const {mesh_vert:v,mesh_face:f}=model;
  const base=3*model.mesh_vertadr[i],nf=3*model.mesh_facenum[i];
  const start=3*model.mesh_faceadr[i],nv=model.mesh_vertnum[i];
  const out=new T.BufferGeometry();
  const width=/hand|wrist/.test(model.mesh_names[i])?.00065:/torso|pelvis/.test(model.mesh_names[i])?.003:.002;
  if(nv<12000){
    out.setAttribute('position',new T.BufferAttribute(v.slice(base,base+3*nv),3));
    out.setIndex(new T.BufferAttribute(new Uint32Array(f.subarray(start,start+nf)),1));
  }else{
    const bins=new Map(),xyz=[],n=[],indices=[],remap=new Uint32Array(nv);
    for(let j=0;j<nv;j++){
      const k=base+3*j,x=v[k],y=v[k+1],z=v[k+2];
      const key=Math.round(x/width)*16777216+Math.round(y/width)*4096+Math.round(z/width);
      let ix=bins.get(key);
      if(ix==null){ix=n.length;bins.set(key,ix);xyz.push(x,y,z);n.push(1)}
      else{xyz[3*ix]+=x;xyz[3*ix+1]+=y;xyz[3*ix+2]+=z;n[ix]++}
      remap[j]=ix;
    }
    for(let j=0;j<n.length;j++)for(let a=0;a<3;a++)xyz[3*j+a]/=n[j];
    for(let j=start;j<start+nf;j+=3){
      const a=remap[f[j]],b=remap[f[j+1]],c=remap[f[j+2]];
      if(a!==b&&a!==c&&b!==c)indices.push(a,b,c);
    }
    out.setAttribute('position',new T.Float32BufferAttribute(xyz,3));out.setIndex(indices);
  }
  out.computeVertexNormals();
  return out;
}

function part(model,i,assets){
  const [x,y,z]=model.geom_size.slice(3*i,3*i+3);
  switch(model.geom_type[i]){
    case 0:return new T.PlaneGeometry(2*x,2*y);
    case 2:return new T.SphereGeometry(x,20,12);
    case 5:return new T.CylinderGeometry(x,x,2*y,48).rotateX(Math.PI/2);
    case 6:return new T.BoxGeometry(2*x,2*y,2*z);
    case 7:return assets[model.geom_dataid[i]];
    default:throw Error('Unexpected visual '+model.geom_names[i]+' · '+model.geom_type[i]);
  }
}
function finish(model,i){
  const mi=model.geom_matid[i],key=model.geom_names[i];
  const body=model.body_names[model.geom_bodyid[i]],kind=model.geom_type[i];
  const rgba=mi<0?model.geom_rgba.slice(4*i,4*i+4):model.mat_rgba.slice(4*mi,4*mi+4);
  const material=(color,roughness=.67,metalness=.055)=>new T.MeshStandardMaterial({color,roughness,metalness});
  if(kind===7){
    if((model.mesh_names[model.geom_dataid[i]]||'').includes('hand'))return material(0xd0d8dc,.47,.22);
    return rgba[0]<.48?material(0x192731,.45,.15):material(0xbcccd5,.36,.32);
  }
  if(body==='item')return material(0xfff1d5,.28,.02);
  if(body.startsWith('drop'))return material(0xc6682e,.33,.1);
  if(key==='source')return material(0xae6a43,.7);
  if(key==='dest')return material(0x148c96,.44,.15);
  if(key==='floor')return material(0x42606a,.92,.015);
  if(key==='cardboard')return material(0xd49051,.89,0);
  if(key==='bay')return material(0x25868d,.47,.2);
  return material(new T.Color().setRGB(rgba[0],rgba[1],rgba[2],T.SRGBColorSpace),.65);
}
function remove(group,keep){
  group.traverse(mesh=>{
    if(mesh.geometry&&!keep?.has(mesh.geometry))mesh.geometry.dispose();
    mesh.material?.dispose();
  });
  group.clear();
}
export function stage(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
  const scene=new T.Scene(),root=new T.Group();
  scene.background=background();scene.add(root);
  const camera=new T.PerspectiveCamera(37,1,.008,14);camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.16;orbit.maxDistance=4.2;orbit.maxPolarAngle=Math.PI*.53;
  orbit.enableDamping=false;orbit.screenSpacePanning=true;
  const key=new T.DirectionalLight(0xfff3dc,2.4);
  key.position.set(1.7,-1.15,3.1);key.target.position.set(.24,0,.8);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.94,right:.94,top:1,bottom:-1,near:1.15,far:4.9});
  key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00019;key.shadow.normalBias=.0005;
  const rim=new T.DirectionalLight(0xc0f2ff,1.4);rim.position.set(-1.3,.7,1.7);
  scene.add(new T.HemisphereLight(0xf0fbff,0x8f9b91,1.57),key,key.target,rim);

  const contact=new T.InstancedMesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({
    color:0xffb347,depthTest:false,depthWrite:false,transparent:true,opacity:.95}),40);
  contact.count=0;contact.frustumCulled=false;contact.renderOrder=20;scene.add(contact);
  const matrix=new T.Matrix4(),rot=new T.Matrix4(),objects=[],assets=[];
  let cup=true,shot='work',last=null,show=true,alive=true,raf=0;
  const draw=()=>{
    if(!alive||raf)return;
    raf=requestAnimationFrame(()=>{raf=0;if(alive&&last)renderer.render(scene,camera)});
  };
  const resize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w>0&&h>0){
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw()
    }
  };
  const ro=new ResizeObserver(resize);
  ro.observe(canvas);
  orbit.addEventListener('change',draw);
  function frame(name){
    shot=name;
    const extra=Math.max(1,(cup?1.465:1.36)/camera.aspect);
    const shots=cup?{
      work:[[.355,-.151,.862],[.54,-.31,.31]],
      edge:[[.371,-.026,.844],[.328,-.115,.052]],
      track:[[.37,-.24,.852],[.36,-.18,.24]],
      torso:[[.169,-.065,.998],[1.05,-.74,.46]],
      body:[[.12,-.04,.701],[2.32,-1.19,.93]]
    }:{
      work:[[.19,0,.913],[1.03,-1.085,.33]],
      edge:[[.309,.207,.924],[.46,-.71,.115]],
      track:[[.32,-.25,.86],[.656,-.70,.405]],
      torso:[[.166,.02,.96],[1.33,.16,.226]],
      body:[[.15,0,.715],[1.8,-1.82,.991]]
    };
    const [center,offset]=shots[name]||shots.work;
    orbit.target.set(...center);
    if(name==='track'&&last)orbit.target.fromArray(last.xyz).z+=cup?.047:0;
    camera.position.copy(orbit.target).addScaledVector(V(...offset),extra);
    orbit.update();draw()
  }
  function setup(m){
    const next=m.body_names.includes('item'),switching=assets.length===0||next!==cup;
    if(m.mesh_vert)for(let i=0;i<m.nmesh;i++)assets[i]=surface(m,i);
    remove(root,new Set(assets));objects.length=0;last=null;cup=next;
    for(let i=0;i<m.nbody;i++){const g=new T.Group();objects.push(g);root.add(g)}
    const hasView=new Set(m.geom_names.filter(x=>x.endsWith('_vis')).map(x=>x.slice(0,-4)));
    for(let i=0;i<m.ngeom;i++){
      const name=m.geom_names[i],g=m.geom_group[i],body=m.geom_bodyid[i],type=m.geom_type[i];
      if(g===3||(type===7&&g!==2)||hasView.has(name))continue;
      if(m.body_names[body].includes('_hand_')&&type!==7)continue;
      const mesh=new T.Mesh(part(m,i,assets),finish(m,i));
      mesh.position.fromArray(m.geom_pos,3*i);
      const j=4*i,q=m.geom_quat;
      mesh.quaternion.set(q[j+1],q[j+2],q[j+3],q[j]);
      mesh.castShadow=!!body;mesh.receiveShadow=true;
      objects[body].add(mesh);
    }
    resize();if(switching)frame('work')
  }
  function paint({pose,data},dots){
    show=dots;
    const {R,xyz}=pose;
    for(let b=0;b<objects.length;b++){
      const k=b*9;
      rot.set(R[k],R[k+1],R[k+2],0,R[k+3],R[k+4],R[k+5],0,R[k+6],R[k+7],R[k+8],0,0,0,0,1);
      objects[b].position.fromArray(xyz,b*3);objects[b].quaternion.setFromRotationMatrix(rot);
    }
    contact.count=show?data.contacts.length:0;
    for(let i=0;i<contact.count;i++){
      const row=data.contacts[i],r=(cup?.00145:.0032)*(1+Math.min(1.2,Math.log1p(row[3])*.33));
      contact.setMatrixAt(i,matrix.makeScale(r,r,r).setPosition(...row.slice(0,3)));
    }
    contact.instanceMatrix.needsUpdate=true;
    if(shot==='track'){
      const target=V(...data.xyz);target.z+=cup?.047:0;
      const delta=target.clone().sub(orbit.target);
      camera.position.add(delta);orbit.target.copy(target);orbit.update()
    }
    last=data;draw()
  }
  signal.addEventListener('abort',()=>{
    alive=false;cancelAnimationFrame(raf);ro.disconnect();orbit.dispose();
    scene.background.dispose();key.shadow.dispose();
    remove(scene);contact.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {setup,paint,camera:frame}
}
