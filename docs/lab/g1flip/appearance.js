import * as T from '../vendor/three.module.min.js';

// This reader is intentionally specific to the pinned, uncompressed G1 GLB.
// Every mesh is already in its own MuJoCo body's local Three.js frame.
function requireLayout(ok){
  if(!ok)throw new Error('Unexpected Unitree G1 mesh layout');
}

function material(name){
  const finish={
    ceramic:[0xe7ecef,.36,.33], silver:[0x98a3ae,.54,.34],
    steel:[0x87939e,.63,.28], slate:[0x424c57,.46,.38],
    carbon:[0x22272c,.27,.41], grip:[0x17191c,.03,.72],
    ink:[0x13181c,.31,.34], visor:[0x0c1520,.52,.21]
  }[name];
  requireLayout(Array.isArray(finish));
  const [color,metalness,roughness]=finish;
  const options={name,color,metalness,roughness,vertexColors:true};
  return name==='visor'
    ?new T.MeshPhysicalMaterial({...options,clearcoat:.44,clearcoatRoughness:.18})
    :new T.MeshStandardMaterial(options);
}

export function robot(glb,parts){
  const data=new DataView(glb);
  const read=i=>data.getUint32(i,true);
  requireLayout(read(0)===0x46546c67&&read(4)===2&&read(8)===glb.byteLength&&read(16)===0x4e4f534a);
  const bin=28+read(12);
  requireLayout(read(bin-4)===0x004e4942&&bin+read(bin-8)===glb.byteLength);
  const model=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,read(12))));
  const bodies=parts.map(name=>Object.assign(new T.Group(),{name,bounds:new T.Box3()}));
  const byName=new Map(bodies.map(body=>[body.name,body]));
  const paints=new Map();
  requireLayout(byName.size===30&&bodies.length===30&&model.nodes.length===57);
  function attribute(id,type,component,width,ArrayType){
    const a=model.accessors[id], view=model.bufferViews[a.bufferView];
    const size=a.count*width*ArrayType.BYTES_PER_ELEMENT;
    requireLayout(a.type===type&&a.componentType===component&&!a.sparse&&
      view.buffer===0&&!view.byteStride&&size+(a.byteOffset||0)<=view.byteLength&&
      view.byteOffset+view.byteLength<=glb.byteLength-bin);
    const src=new ArrayType(glb,bin+view.byteOffset+(a.byteOffset||0),a.count*width);
    return new T.BufferAttribute(src,width,!!a.normalized);
  }
  for(const node of model.nodes){
    const [name,finish]=node.name.split('__');
    const body=byName.get(name);
    const {primitives}=model.meshes[node.mesh];
    requireLayout(body&&!node.children&&!node.matrix&&!node.translation&&!node.rotation&&!node.scale&&
      primitives.length===1&&primitives[0].mode===4);
    const {attributes:{POSITION,NORMAL,COLOR_0},indices}=primitives[0];
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',attribute(POSITION,'VEC3',5126,3,Float32Array));
    geometry.setAttribute('normal',attribute(NORMAL,'VEC3',5126,3,Float32Array));
    geometry.setAttribute('color',attribute(COLOR_0,'VEC4',5121,4,Uint8Array));
    geometry.setIndex(attribute(indices,'SCALAR',5125,1,Uint32Array));
    const {min,max}=model.accessors[POSITION];
    geometry.boundingBox=new T.Box3(new T.Vector3(...min),new T.Vector3(...max));
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
    body.bounds.union(geometry.boundingBox);
    if(!paints.has(finish))paints.set(finish,material(finish));
    const mesh=new T.Mesh(geometry,paints.get(finish));
    mesh.name=node.name;
    mesh.castShadow=mesh.receiveShadow=true;
    body.add(mesh);
  }
  requireLayout(bodies.every(body=>body.children.length));
  return bodies;
}

// Softbox reflections help resolve the visor and bare metal at phone scale.
// They are lights only. Nothing is added to the robot's geometry.
export function studioLights(scene,renderer){
  const c=document.createElement('canvas');
  c.width=512;c.height=256;
  const ctx=c.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,c.height);
  for(const [y,color] of [[0,'#acbdca'],[.35,'#647184'],[.5,'#18202a'],[1,'#374342']]){
    sky.addColorStop(y,color);
  }
  ctx.fillStyle=sky;ctx.fillRect(0,0,512,256);
  ctx.fillStyle='#fffdf9';ctx.fillRect(50,42,122,31);ctx.fillRect(352,73,29,64);
  ctx.fillStyle='#c6e8ff';ctx.fillRect(235,95,84,12);ctx.fillRect(455,50,12,65);
  const env=new T.CanvasTexture(c);
  env.mapping=T.EquirectangularReflectionMapping;
  env.colorSpace=T.SRGBColorSpace;
  scene.environment=env;
  scene.environmentIntensity=.85;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const key=new T.DirectionalLight(0xfff2e4,2.86);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-1.65,right:1.65,bottom:-1.65,top:1.65,near:.5,far:9});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-.00018;key.shadow.normalBias=.0022;
  const edge=new T.DirectionalLight(0xb6dfff,2.62);
  edge.position.set(2,1.25,-2);
  const fill=new T.DirectionalLight(0xe0f6ff,.7);
  fill.position.set(-1.5,1.1,-1);
  scene.add(key,key.target,edge,fill,new T.HemisphereLight(0xebf2ff,0xc6c1ba,1.24));
  return centre=>{
    key.target.position.copy(centre);
    key.position.set(-1.95,3.9,2.35).add(centre);
  };
}
