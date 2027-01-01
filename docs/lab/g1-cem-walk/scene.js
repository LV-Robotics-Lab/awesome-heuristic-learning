import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function texture(size,paint){
  const el=document.createElement('canvas');
  el.width=el.height=size;
  paint(el.getContext('2d'),size);
  const map=new T.CanvasTexture(el);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Cluster only the render copy. The solver consumes the untouched BSD assets.
function surface({vertices:v,faces:f}){
  const scale=f.length>52000?305:f.length>18000?440:670;
  const cells=new Map(),points=[],counts=[],ids=[],mapped=[];
  for(let k=0;k<v.length;k+=3){
    const key=Math.round(v[k]*scale)+4096*Math.round(v[k+1]*scale)+16777216*Math.round(v[k+2]*scale);
    let j=cells.get(key);
    if(j===undefined){
      j=counts.length;cells.set(key,j);
      points.push(v[k],v[k+1],v[k+2]);counts.push(1);
    }else{
      points[3*j]+=v[k];points[3*j+1]+=v[k+1];points[3*j+2]+=v[k+2];counts[j]++;
    }
    mapped.push(j);
  }
  for(let k=0;k<f.length;k+=3){
    const a=mapped[f[k]],b=mapped[f[k+1]],c=mapped[f[k+2]];
    if(a!==b&&a!==c&&b!==c)ids.push(a,b,c);
  }
  for(let k=0;k<points.length;k++)points[k]/=counts[Math.floor(k/3)];
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));
  mesh.setIndex(ids);mesh.computeVertexNormals();mesh.computeBoundingSphere();
  return mesh;
}

function ground(){
  const map=texture(1024,(g,s)=>{
    g.fillStyle='#d5e0e4';g.fillRect(0,0,s,s);
    for(let i=0;i<=4;i++){
      const line=i*s/4;
      g.fillStyle=i%2?'#bdcfd4':'#a9c0c7';
      g.fillRect(line,0,2,s);g.fillRect(0,line,s,2);
    }
    g.fillStyle='#7c9ba3';
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++)g.fillRect(i*s/4-4,j*s/4-4,8,8);
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(32,32);
  const floor=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshBasicMaterial({map}));
  return floor;
}

function marks(color){
  const path=new T.Group();
  const stripe=new T.Mesh(new T.PlaneGeometry(7,.012),new T.MeshBasicMaterial({color}));
  for(const side of [-1,1]){
    const edge=stripe.clone();
    edge.position.set(1.5,side*.68,.001);path.add(edge);
  }
  for(let i=0;i<=4;i++){
    const map=texture(256,g=>{
      g.fillStyle=color;
      g.fillRect(0,0,256,12);
      g.textAlign='center';g.font='bold 100px sans-serif';
      g.fillText(i+'m',128,110);
    });
    const label=new T.Mesh(new T.PlaneGeometry(.32,.32),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    label.position.set(i,-.84,.002);path.add(label);
  }
  return path;
}

function paintBone(q,v,k=0){q.set(v[k+1],v[k+2],v[k+3],v[k]).normalize()}

export function arena(node,model,context){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  node.prepend(canvas);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.026,44);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enableDamping=false;orbit.enablePan=false;
  orbit.minDistance=1.12;orbit.maxDistance=6;
  orbit.minPolarAngle=.14;orbit.maxPolarAngle=Math.PI*.493;
  const fog=new T.Fog(0xb6c7cd,4,12);
  scene.background=fog.color;scene.fog=fog;
  const sun=new T.DirectionalLight(0xfff8ee,2.05),rim=new T.DirectionalLight(0xf2fdff,1.65);
  sun.position.set(3,-4,7);rim.position.set(-2,4,2);
  scene.add(sun,rim,new T.HemisphereLight(0xf5faff,0x829099,1.68),ground());
  const bones=Array.from({length:model.n},()=>new T.Group());
  scene.add(...bones);
  for(const s of model.shapes){
    const tint=new T.Color().setRGB(...s.color,T.SRGBColorSpace);
    const part=new T.Mesh(surface(s),new T.MeshStandardMaterial({color:tint,roughness:.46,metalness:.19}));
    part.position.fromArray(s.p);paintBone(part.quaternion,s.r);
    bones[s.bone].add(part);
  }
  const routes=[marks('#96592e'),marks('#16766d')];
  scene.add(...routes);
  function shadow(width,depth){
    const map=texture(128,g=>{
      const l=g.createRadialGradient(64,64,1,64,64,64);
      l.addColorStop(0,'rgba(9,22,37,.66)');l.addColorStop(.55,'rgba(14,35,48,.23)');
      l.addColorStop(1,'rgba(15,40,50,0)');g.fillStyle=l;g.fillRect(0,0,128,128);
    });
    const s=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    scene.add(s);return s;
  }
  const soft=shadow(1.45,.83);
  soft.material.opacity=.41;
  const feet=context.feet.map((id,i)=>{
    const ring=new T.Mesh(new T.RingGeometry(.091,.104,48),
      new T.MeshBasicMaterial({color:i?0x3167af:0xd25123,transparent:true,depthWrite:false}));
    scene.add(ring);
    return {id,ring,disc:shadow(.44,.24)};
  });
  let w=0,h=0,last=null,view='both',drawing=false;
  function size(){
    w=Math.max(2,node.clientWidth);h=Math.max(2,node.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.9));
    renderer.setSize(w,h,false);
    render();
  }
  const offset=new T.Vector3(),target=new T.Vector3();
  function render(){
    if(!last||drawing||w<=0)return;
    drawing=true;
    offset.copy(camera.position).sub(orbit.target);
    const track=view==='track',low=view==='feet';
    renderer.setScissorTest(true);
    for(let i=0;i<2;i++){
      const {pose,force}=last[i];
      routes[i].visible=true;routes[1-i].visible=false;
      for(let j=1;j<bones.length;j++){
        const b=bones[j];
        b.position.fromArray(pose,j*3);
        b.position.x-=context.origin[0];
        paintBone(b.quaternion,pose,3*bones.length+j*4);
      }
      const p=bones[1].position;
      soft.position.set(p.x-.06,p.y,.003);
      for(let k=0;k<feet.length;k++){
        const {id,ring,disc}=feet[k],r=bones[id].position;
        disc.position.set(r.x+.03,r.y,.005);
        disc.material.opacity=Math.min(1,.065/Math.max(.065,r.z));
        const n=force?.[k]||0;
        ring.visible=n>=context.load;
        ring.material.opacity=Math.min(1,.48+n/420);
        ring.scale.set(1.42+Math.min(.25,n/1800),.78,1);
        ring.position.set(r.x+.03,r.y,.006);
      }
      const x=Math.round(w*i/2),width=Math.round(w*(i+1)/2)-x;
      renderer.setViewport(x,0,width,h);renderer.setScissor(x,0,width,h);
      camera.aspect=width/h;camera.updateProjectionMatrix();
      target.set(track?1.55:p.x,track?0:p.y,low ? .33 : .72);
      camera.position.copy(offset).add(target);camera.lookAt(target);
      renderer.render(scene,camera);
    }
    renderer.setScissorTest(false);
    camera.position.copy(offset).add(orbit.target);camera.lookAt(orbit.target);
    drawing=false;
  }
  function home(name=view){
    view=name;
    if(name==='track')camera.position.set(-.18,-5.78,2.12);
    else if(name==='feet')camera.position.set(.62,-1.42,.47);
    else camera.position.set(1.63,-3.02,.89);
    orbit.target.set(0,0,0);orbit.update();render();
  }
  const observer=new ResizeObserver(size);
  observer.observe(node);
  orbit.addEventListener('change',render);
  home();size();
  return {
    paint(pair){last=pair;render()},
    home,
    dispose(){
      observer.disconnect();orbit.dispose();
      const assets=new Set();
      scene.traverse(m=>{
        for(const item of [m.geometry,m.material,m.material?.map])if(item)assets.add(item);
      });
      for(const item of assets)item.dispose();
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
