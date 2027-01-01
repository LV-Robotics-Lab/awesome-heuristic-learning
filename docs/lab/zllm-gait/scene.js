import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {visuals} from './assets.js';

// The scene is a read-only observer. The firmware has its own calibrated
// 160 x 120 renderer in the worker. Orbit, light, occlusion and overlays
// on this canvas can never change a pixel received by the policy.
function meshes(bank){
  const b=bank.buffer,d=new DataView(b,bank.byteOffset,bank.byteLength);
  const table=[];
  let at=4;
  for(let i=0;i<d.getUint32(0,true);i++){
    const n=d.getUint32(at,true),f=d.getUint32(at+4,true);
    at+=8;
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.BufferAttribute(new Float32Array(b,at,n*3),3));
    at+=12*n;
    shape.setIndex(new T.BufferAttribute(new Uint16Array(b,at,f*3),1));
    at=(at+6*f+3)&~3;
    shape.computeVertexNormals();
    table.push(shape);
  }
  // Unit boxes with separate normals and texture coordinates on each face.
  table[0]=new T.BoxGeometry(2,2,2);
  return table;
}
function texture(bytes,width){
  const rgba=new Uint8Array(width*width*4);
  for(let i=0,j=0;i<bytes.length;){
    rgba[j++]=bytes[i++];rgba[j++]=bytes[i++];rgba[j++]=bytes[i++];rgba[j++]=255;
  }
  const tex=new T.DataTexture(rgba,width,width);
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}
const matrix=new T.Matrix4();
function pose(obj,a,i){
  matrix.set(a[i],a[i+1],a[i+2],0,a[i+3],a[i+4],a[i+5],0,
    a[i+6],a[i+7],a[i+8],0,0,0,0,1);
  obj.quaternion.setFromRotationMatrix(matrix);
}
function build(cfg,{layout,bank,textures,count}){
  const parts=meshes(bank),maps=[],material=new Map(),boxes=new Map();
  for(const {id,bytes,width} of textures)maps[id]=texture(bytes,width);
  const root=new T.Group(),decor=[];
  const bodies=Array.from({length:cfg.bodies},()=>{
    const b=new T.Group();root.add(b);return b;
  });
  const shapes=[];
  for(let i=0;i<count;i++){
    const r=layout.subarray(11+i*28,11+(i+1)*28);
    const [body,part,tex]=r,arm=body>0&&body<=27;
    const key=[+arm,tex,...r.slice(20,23),r[3],r[4]].join();
    if(!material.has(key)){
      const color=new T.Color().setRGB(r[20],r[21],r[22],T.SRGBColorSpace);
      const m=new T.MeshStandardMaterial({color,map:maps[tex]??null,roughness:arm?.48:.92,
        metalness:arm?.27:.01,side:T.DoubleSide});
      material.set(key,m);
    }
    let geo=parts[part];
    if(tex>=0&&part===0){
      const rx=r[23]*r[5],ry=r[24]*r[6],tag=[rx,ry].join();
      if(!boxes.has(tag)){
        const g=geo.clone(),uv=g.getAttribute('uv');
        for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*rx,1-uv.getY(j)*ry);
        boxes.set(tag,g);
      }
      geo=boxes.get(tag);
    }
    const mesh=new T.Mesh(geo,material.get(key));
    mesh.position.fromArray(r,8);mesh.scale.fromArray(r,5);pose(mesh,r,11);
    mesh.receiveShadow=true;
    mesh.castShadow=arm||(r[27]===0&&r[26]!==0&&r[25]<.70);
    mesh.updateMatrix();mesh.matrixAutoUpdate=false;
    if(r[27]===1&&!body)decor.push(mesh);
    if(body===0&&r[27]===0&&r[26]!==0&&r[25]<1.2)shapes.push(mesh);
    bodies[body].add(mesh);
  }
  return {root,bodies,decor,shapes,maps,close(){
    for(const g of [...parts,...boxes.values(),...material.values(),...maps])g?.dispose();
    root.removeFromParent();
  }};
}
function highlights(scene){
  const marker=new T.Group();
  scene.add(marker);
  const beam=[];
  for(let i=0;i<4;i++){
    const color=[0xd75c23,0xffb82c,0x05977a,0x147fbb][i];
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
    const line=new T.Line(g,new T.LineBasicMaterial({color,depthTest:false}));
    line.frustumCulled=false;line.renderOrder=10;
    const dot=new T.Mesh(new T.SphereGeometry(.009,10,6),new T.MeshBasicMaterial({color}));
    dot.renderOrder=11;
    marker.add(line,dot);beam.push([line,dot]);
  }
  const joint=new T.Mesh(new T.SphereGeometry(.022,18,10),
    new T.MeshBasicMaterial({color:0xf67132,depthTest:false,opacity:.88,transparent:true}));
  joint.renderOrder=20;marker.add(joint);
  return {
    update(f,idx,rays){
      for(let i=0;i<4;i++){
        const [line,dot]=beam[i],b=f.beams,d=b[15+i];
        line.visible=dot.visible=!!(rays&&f.status[1]>=40&&d>=.04&&d<=1.5);
        if(!line.visible)continue;
        dot.position.fromArray(b,3+3*i).multiplyScalar(d);
        dot.position.add(new T.Vector3().fromArray(b));
        const attr=line.geometry.getAttribute('position');
        attr.setXYZ(0,...b.slice(0,3));attr.setXYZ(1,...dot.position.toArray());
        attr.needsUpdate=true;
      }
      joint.visible=idx!=null&&f.anchors.length===69;
      if(joint.visible)joint.position.fromArray(f.anchors,3*(idx+1));
    },
    dispose(){marker.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})}
  };
}
const offsets={
  follow:[.82,-1.40,.23],side:[.02,-1.62,.11],front:[1.73,.02,.08],
  behind:[-2.0,-.05,.57],plan:[-.08,-.02,2.05],wide:[1.83,-3.25,1.28]
};

export function viewport(canvas,signal){
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.025,60);
  scene.background=new T.Color(0xe1edf0);
  scene.fog=new T.Fog(0xe1edf0,5,23);
  cam.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const controls=new OrbitControls(cam,canvas);
  controls.enablePan=false;controls.minDistance=.58;controls.maxDistance=6;
  controls.maxPolarAngle=Math.PI*.525;
  controls.zoomSpeed=.65;
  const key=new T.DirectionalLight(0xfff5df,2.2),fill=new T.DirectionalLight(0xb3dbff,.74);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-1.36,right:1.36,top:1.36,bottom:-1.36,near:.1,far:9});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00015;key.shadow.normalBias=.002;key.shadow.radius=2;
  key.shadow.mapSize.set(1024,1024);
  const ambient=new T.HemisphereLight(0xeefaff,0xffebde,1.68);
  ambient.position.set(0,0,1);
  scene.add(key,key.target,fill,fill.target,ambient);
  const extras=highlights(scene);
  const target=new T.Vector3(),delta=new T.Vector3();
  const lightOffset=new T.Vector3(1.38,-.74,2.6),rim=new T.Vector3(-1.55,1.43,1.04);
  let world=null,angle='follow',config,ready=false,stopped=false,changing=false;
  let field=35,turn=0;
  function render(){
    if(!ready||changing||stopped)return;
    // Hide the near-side visual wall only in this observer view.
    for(const wall of world.decor){
      wall.visible=(cam.position.y-target.y)*(wall.position.y-target.y)<=.015;
    }
    for(const mesh of world.shapes)
      mesh.visible=Math.abs(mesh.position.x-target.x)<9;
    renderer.render(scene,cam);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(1.75,devicePixelRatio||1));
    renderer.setSize(w,h,false);cam.aspect=w/h;
    // Clear the sensor inset and the touch controls in a narrow observer.
    // This camera is independent of the 160 x 120 sensor.
    field=35+11*Math.max(0,Math.min(1,(1.55-cam.aspect)/.58));
    cam.fov=field+5.8*turn;
    cam.updateProjectionMatrix();render();
  }
  function view(name){
    angle=name;
    changing=true;
    cam.position.fromArray(offsets[angle]||offsets.follow).add(target);
    controls.target.copy(target);controls.update();
    changing=false;render();
  }
  function update(f,selected=null,rays=false){
    if(!world||stopped)return;
    for(let i=1;i<world.bodies.length;i++){
      const group=world.bodies[i];
      group.position.fromArray(f.xyz,3*i);
      pose(group,f.mat,9*i);
    }
    // Leave room below both arms when the pelvis is inverted. Adjust only
    // this viewer, continuously from the actual free-joint quaternion.
    turn=Math.max(0,Math.min(1,(f.q[4]**2+f.q[5]**2-.08)/.92));
    if(cam.fov!==field+5.8*turn){
      cam.fov=field+5.8*turn;
      cam.updateProjectionMatrix();
    }
    const z=f.ground+.44-.074*turn;
    delta.set(f.q[0]+(angle==='front'?0:.035-.064*turn),f.q[1],z).sub(target);
    target.add(delta);cam.position.add(delta);
    key.position.copy(target).add(lightOffset);key.target.position.copy(target);
    fill.position.copy(target).add(rim);fill.target.position.copy(target);
    changing=true;
    controls.target.copy(target);controls.update();
    extras.update(f,selected==null?null:config.idx[selected],rays);
    changing=false;ready=true;
    render();
  }
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  controls.addEventListener('change',render);
  signal.addEventListener('abort',()=>{
    stopped=true;ro.disconnect();controls.dispose();extras.dispose();
    key.shadow.dispose();world?.close();renderer.dispose();
  },{once:true});
  return {
    async load(cfg){
      ready=false;
      if(config?.name===cfg.name)return;
      const art=await visuals(cfg.name);
      if(stopped)return;
      const fresh=build(cfg,art);
      world?.close();world=fresh;config=cfg;
      scene.add(world.root);view(angle);
    },
    update,view
  };
}
