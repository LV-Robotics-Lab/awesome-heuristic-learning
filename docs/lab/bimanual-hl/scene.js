// The free observer is downstream of mjv_updateScene. It cannot supply pixels
// to the controller. The policy's three cameras live inside the worker.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const vec=(...x)=>new T.Vector3(...x);
function tableTexture({w,h,data}){
  const bytes=new Uint8Array(w*h*4);
  for(let i=0,j=0;i<data.length;i+=3,j+=4){
    bytes[j]=data[i];bytes[j+1]=data[i+1];bytes[j+2]=data[i+2];bytes[j+3]=255;
  }
  const map=new T.DataTexture(bytes,w,h,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}
function build(scene,raw){
  const meshes=new Map(),maps=new Map(),groups=new Map(),buf=new Map();
  const all=[];
  for(const item of raw.items){
    // Omit only the outer room from the inspection view. It stays in camera RGB.
    if((item.body===0&&item.bound>1.5)||
       ['floor','front_wall','back_wall','left_wall','right_wall'].includes(item.name))continue;
    const {key,tiling:[u,v],tex,color:c}=item;
    const gkey=[key,u,v].join('/');
    let geo=meshes.get(gkey);
    if(!geo){
      geo=new T.BufferGeometry();
      const source=raw.meshData[key];
      if(!buf.has(key))buf.set(key,new T.InterleavedBuffer(source,8));
      const data=buf.get(key);
      geo.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
      geo.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3));
      if(u){
        const st=new Float32Array(source.length/4);
        for(let i=0,j=0;i<source.length;i+=8,j+=2){st[j]=u*source[i]-.5;st[j+1]=v*source[i+1]-.5}
        geo.setAttribute('uv',new T.BufferAttribute(st,2));
      }else geo.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,6));
      meshes.set(gkey,geo);
    }
    if(tex>=0&&!maps.has(tex))maps.set(tex,tableTexture(raw.textures[tex]));
    const alpha=c[3]<.995;
    const mk=[gkey,tex,...c,item.spec,item.shine,alpha?item.id:''].join('/');
    if(!groups.has(mk)){
      const material=new T.MeshPhongMaterial({
        color:new T.Color().setRGB(c[0],c[1],c[2],T.SRGBColorSpace),
        specular:new T.Color().setScalar(Math.max(.015,item.spec*.25)),shininess:Math.max(4,item.shine),
        map:maps.get(tex)||null,transparent:alpha,opacity:c[3],depthWrite:!alpha,
        side:alpha?T.DoubleSide:T.FrontSide
      });
      groups.set(mk,{material,geo,parts:[],alpha});
    }
    groups.get(mk).parts.push({k:item.id*12,scale:vec(...item.scale)});
  }
  for(const {parts,geo,material,alpha} of groups.values()){
    const node=new T.InstancedMesh(geo,material,parts.length);
    node.instanceMatrix.setUsage(T.DynamicDrawUsage);
    node.castShadow=!alpha;node.receiveShadow=true;node.frustumCulled=false;
    scene.add(node);all.push({node,parts});
  }
  const matrix=new T.Matrix4();
  return {
    pose(p){
      for(const {node,parts} of all){
        for(let i=0;i<parts.length;i++){
          const {k,scale}=parts[i];
          matrix.set(p[k+3],p[k+4],p[k+5],p[k],p[k+6],p[k+7],p[k+8],p[k+1],
            p[k+9],p[k+10],p[k+11],p[k+2],0,0,0,1);
          node.setMatrixAt(i,matrix.scale(scale));
        }
        node.instanceMatrix.needsUpdate=true;
        node.boundingSphere=null;
      }
    },
    close(){
      for(const {node} of all){scene.remove(node);node.material.dispose();node.dispose()}
      for(const g of meshes.values())g.dispose();
      for(const t of maps.values())t.dispose();
    }
  };
}
export function observer(canvas,signal,pause){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.setClearColor(0x213533,0);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.006,5);
  camera.up.set(0,0,1);camera.position.set(-.84,-.48,.68);
  const orbit=new OrbitControls(camera,canvas);
  orbit.maxPolarAngle=Math.PI*.485;orbit.minDistance=.068;orbit.maxDistance=2.4;
  const key=new T.DirectionalLight(0xffefda,2.01);
  key.position.set(-.2,-.78,1.37);key.target.position.set(.12,-.31,.05);
  key.castShadow=true;
  key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{near:.08,far:3,left:-.75,right:.75,top:.67,bottom:-.67});
  key.shadow.bias=-.0003;key.shadow.normalBias=.00065;
  const edge=new T.DirectionalLight(0xdef4ff,1.66);
  edge.position.set(.57,.32,.7);
  scene.add(key,key.target,edge,new T.HemisphereLight(0xf2fbff,0xc19774,1.48));
  const spots=new T.InstancedMesh(new T.SphereGeometry(1,12,7),
    new T.MeshBasicMaterial({color:0xff4f1c,depthTest:false,transparent:true,opacity:.87}),256);
  spots.frustumCulled=false;spots.renderOrder=2;spots.count=0;scene.add(spots);
  let width=0,height=0,preset='wide',manual=false,snapshot,current,model,contacts=false;
  function fit(){
    if(!snapshot||manual||!width)return;
    const {state,phase}=snapshot;
    const box=vec(...state.box);
    const zoom=preset==='auto'&&['brace','engage','unhook','sweep','regrip'].includes(phase);
    const target=vec(.056,-.275,.104),offset=vec(-1.01,-.247,.71);
    if(zoom||preset==='latch'){
      target.copy(box).add(vec(0,0,.056));
      offset.set(-.223,.223,.155);
    }else if(preset==='side'||(preset==='auto'&&['proof','done'].includes(phase))){
      target.copy(box).add(vec(.029,0,.055));
      offset.set(.265,-.265,.182);
    }
    const factor=Math.max(1,1.55/camera.aspect);
    camera.position.copy(target).addScaledVector(offset,factor);
    orbit.target.copy(target);orbit.update();
  }
  function render(){
    if(width&&height&&canvas.isConnected)renderer.render(scene,camera);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||width===w&&height===h)return;
    width=w;height=h;renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();fit();render();
  }
  const dotted=new T.Matrix4();
  function points(){
    spots.count=0;
    if(!contacts||!snapshot)return;
    for(const [a,b,dist,pos] of snapshot.state.contacts){
      const cross=(a.includes('piper')&&b.includes('metal'))||(b.includes('piper')&&a.includes('metal'));
      if(!(cross||a.includes('pad')||b.includes('pad')||a.includes('catch')||b.includes('catch')||
           a.includes('latch')||b.includes('latch')))continue;
      dotted.makeScale(.0025,.0025,.0025);dotted.setPosition(...pos);
      spots.setMatrixAt(spots.count++,dotted);
    }
    spots.instanceMatrix.needsUpdate=true;
  }
  function display(next,surface){
    if(!next?.state||!surface||snapshot?.pose===next.pose)return;
    if(current!==surface){
      current=surface;model?.close();model=build(scene,current);manual=false;
    }
    snapshot=next;
    model.pose(next.pose);points();resize();fit();render();
  }
  orbit.addEventListener('start',()=>{manual=true;pause()});
  orbit.addEventListener('change',()=>{if(manual)render()});
  const resizeWatch=new ResizeObserver(resize);resizeWatch.observe(canvas);
  signal.addEventListener('abort',()=>{
    resizeWatch.disconnect();model?.close();
    spots.geometry.dispose();spots.material.dispose();spots.dispose();
    orbit.dispose();key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {
    display,reset(){snapshot=null;current=null;model?.close();model=null;spots.count=0;render()},
    choose(name){manual=false;preset=name;resize();fit();render()},
    mark(enable){contacts=enable;points();render()}
  };
}
