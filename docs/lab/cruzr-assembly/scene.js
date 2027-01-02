import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function station(g,root){
  const bodies=g.bodies.map(()=>new T.Group());
  root.add(...bodies);
  // Keep the shape, origin and orientation of every visible MuJoCo geom.
  // Batched surfaces cut draw calls on the casting's 768 individual facets.
  const batch=new Map(),modelCache=new Map();
  function shape(i){
    const kind=g.geom_type[i],k=g.geom_dataid[i],p=i*3;
    const [a,b,c]=g.geom_size.subarray(p,p+3);
    if(kind===7){
      if(!modelCache.has(k)){
        const v=3*g.mesh_vertadr[k],n=3*g.mesh_vertnum[k],f=3*g.mesh_faceadr[k],nf=3*g.mesh_facenum[k];
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.BufferAttribute(g.mesh_vert.slice(v,v+n),3));
        geo.setIndex(new T.BufferAttribute(new Uint32Array(g.mesh_face.subarray(f,f+nf)),1));
        geo.computeVertexNormals();
        modelCache.set(k,geo);
      }
      return modelCache.get(k);
    }
    if(kind===0)return new T.PlaneGeometry(a*2,b*2);
    if(kind===6)return new T.BoxGeometry(a*2,b*2,c*2);
    if(kind===5)return new T.CylinderGeometry(a,a,b*2,64).rotateX(Math.PI/2);
    if(kind===3)return new T.CapsuleGeometry(a,b*2,8,20).rotateX(Math.PI/2);
    throw Error('Unexpected visible geometry '+kind);
  }
  for(let i=0;i<g.geom_type.length;i++){
    if(g.geom_group[i]===3||g.geom_group[i]===5)continue;
    const b=g.geom_bodyid[i],name=g.names[i],body=g.bodies[b],m=g.geom_matid[i];
    if(name==='observed_background')continue; // cropped survey backdrop, no collisions
    const [r,h,k,a]=m<0?g.geom_rgba.subarray(i*4,i*4+4):g.mat_rgba.subarray(m*4,m*4+4);
    if(a<.01)continue;
    let color=new T.Color().setRGB(r,h,k,T.SRGBColorSpace).getHex();
    // A display palette distinguishes the metal part from the support.
    if(body==='workpiece')color=0xf78342;
    if(body==='turntable')color=name.includes('pilot')?0x02b3ac:0x37676c;
    if(body==='surveyed_table')color=0xcbd7de;
    if(name==='floor')color=0xa4b2b8;
    if(body.startsWith('jx4_'))color=name.includes('pad')?0x1f323c:0x516475;
    const key=b+'-'+color,geo=shape(i),pos=g.geom_pos.subarray(i*3,i*3+3),q=g.geom_quat.subarray(i*4,i*4+4);
    const rot=new T.Quaternion(q[1],q[2],q[3],q[0]);
    const xyz=geo.attributes.position.array,normals=geo.attributes.normal.array,indices=geo.index.array;
    if(g.finish[i]){
      const {width,height}=g.finish[i],rgb=g['rgb'+i],uv=g['uv'+i],faces=g['faces'+i];
      // A seam may split a single spatial vertex into several UV vertices.
      const vertices=new Float32Array(3*uv.length/2),ns=new Float32Array(vertices.length);
      for(let j=0;j<faces.length;j++){
        const dest=faces[j]*3,src=indices[j]*3;
        for(let k=0;k<3;k++){vertices[dest+k]=xyz[src+k];ns[dest+k]=normals[src+k]}
      }
      const shell=new T.BufferGeometry();
      shell.setAttribute('position',new T.BufferAttribute(vertices,3));
      shell.setAttribute('normal',new T.BufferAttribute(ns,3));
      shell.setAttribute('uv',new T.BufferAttribute(uv,2));
      shell.setIndex(new T.BufferAttribute(new Uint32Array(faces),1));
      const rgba=new Uint8Array(4*width*height);
      for(let j=0,k=0;j<rgb.length;j+=3,k+=4){
        rgba[k]=rgb[j];rgba[k+1]=rgb[j+1];rgba[k+2]=rgb[j+2];rgba[k+3]=255;
      }
      const map=new T.DataTexture(rgba,width,height);
      map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;
      map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
      const mesh=new T.Mesh(shell,new T.MeshPhongMaterial({map,shininess:35,specular:0x1e2529}));
      mesh.quaternion.copy(rot);mesh.position.fromArray(pos);
      mesh.castShadow=mesh.receiveShadow=true;bodies[b].add(mesh);continue;
    }
    if(!batch.has(key))batch.set(key,{b,color,list:[],n:0,nf:0});
    const entry=batch.get(key);
    entry.n+=xyz.length;entry.nf+=indices.length;
    entry.list.push({xyz,normals,indices,pos,rot});
  }
  const tmp=new T.Vector3();
  for(const {b,color,list,n,nf} of batch.values()){
    const geo=new T.BufferGeometry(),vs=new Float32Array(n),ns=new Float32Array(n),fs=new Uint32Array(nf);
    let v=0,f=0;
    for(const {xyz,normals,indices,pos,rot} of list){
      const center=new T.Vector3().fromArray(pos);
      for(let j=0;j<indices.length;j++)fs[f++]=indices[j]+v/3;
      for(let j=0;j<xyz.length;j+=3){
        tmp.fromArray(xyz,j).applyQuaternion(rot).add(center).toArray(vs,v);
        tmp.fromArray(normals,j).applyQuaternion(rot).toArray(ns,v);v+=3;
      }
    }
    geo.setAttribute('position',new T.BufferAttribute(vs,3));
    geo.setAttribute('normal',new T.BufferAttribute(ns,3));
    geo.setIndex(new T.BufferAttribute(fs,1));
    const material=new T.MeshPhongMaterial({color,side:T.DoubleSide,shininess:b===1?54:23,specular:b===1?0x836c55:0x252e33});
    const mesh=new T.Mesh(geo,material);
    mesh.receiveShadow=true;mesh.castShadow=b>0;
    bodies[b].add(mesh);
  }
  return bodies;
}
export function scene(canvas,geometry,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const root=new T.Scene(),cam=new T.PerspectiveCamera(37,1,.004,18);
  cam.up.set(0,0,1);root.background=new T.Color(0xd7e1e5);
  const bodies=station(geometry,root);
  const hemi=new T.HemisphereLight(0xeaf7ff,0x9babb7,1.85);hemi.position.set(0,0,2);root.add(hemi);
  const sun=new T.DirectionalLight(0xfff3df,2.1);sun.position.set(1.9,-1.6,3.7);sun.target.position.set(.38,0,.88);
  const fill=new T.DirectionalLight(0xc4edff,.87);fill.position.set(-1.5,1.6,1.8);root.add(sun,sun.target,fill);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.0007;sun.shadow.bias=-.00011;
  Object.assign(sun.shadow.camera,{near:.5,far:6,left:-1,right:1,bottom:-1,top:1});
  const ctl=new OrbitControls(cam,canvas);ctl.minDistance=.12;ctl.maxDistance=4;
  const stationTarget=new T.Vector3(.29,-.05,1.04),stationEye=new T.Vector3(1.41,-1.58,1.70);
  const pin=new T.Vector3(.66,-.249,.875),pinEye=new T.Vector3(.322,.07,.112);
  const toolEye=new T.Vector3(.43,-.15,.175),part=bodies[1].position;
  let track='auto',lastT=0,pose=null,paused=false;
  function draw(){if(!signal.aborted&&pose)renderer.render(root,cam)}
  function frame(t){
    if(paused)return;
    let at=stationTarget.clone(),eye=stationEye.clone();
    if(track==='tool'||track==='pin'){
      at.copy(track==='tool'?part:pin);eye.copy(at).add(track==='tool'?toolEye:pinEye);
    }else if(track==='auto'){
      const ease=(start,end)=>T.MathUtils.smoothstep(t,start,end);
      const close=ease(18,25)*(1-ease(84.05,85.5));
      const seat=ease(33.3,36.65)*(1-ease(63,67));
      const focus=part.clone().lerp(pin,seat);
      at.lerp(focus,close);eye.lerp(focus.clone().add(toolEye.clone().lerp(pinEye,seat)),close);
    }
    ctl.target.copy(at);cam.position.copy(eye);ctl.update();
  }
  function update(row,t){
    if(!row||pose===row)return;
    pose=row;lastT=t;
    const offset=3*bodies.length;
    for(let i=0;i<bodies.length;i++){
      const p=offset+4*i;
      bodies[i].position.fromArray(row,3*i);
      bodies[i].quaternion.set(row[p+1],row[p+2],row[p+3],row[p]);
    }
    frame(t);draw();
  }
  ctl.addEventListener('start',()=>{paused=true});
  ctl.addEventListener('change',()=>{if(paused)draw()});
  const resize=new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    cam.aspect=w/h;
    cam.fov=cam.aspect<1.33?41:37;cam.updateProjectionMatrix();draw();
  });
  resize.observe(canvas);
  signal.addEventListener('abort',()=>{
    resize.disconnect();ctl.dispose();
    root.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {update,home(mode){track=mode;paused=false;frame(lastT);draw()}};
}
