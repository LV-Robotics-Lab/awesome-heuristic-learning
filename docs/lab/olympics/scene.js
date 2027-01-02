import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const colors=[0x00c6b8,0xff7b38],side=[1.22,0];
const add=(root,geo,mat)=>{
  const mesh=new T.Mesh(geo,mat);
  root.add(mesh);
  return mesh;
};

// The two simulations each occupy the center lane. Offset the revised runner
// by one lane for this comparison only. Neither solver sees the other runner.
function track(root,parts){
  for(const p of parts){
    if(p.body)continue;
    const [w,h,z]=p.size;
    const g=p.type===0?new T.PlaneGeometry(w*2,h*2):p.type===5?new T.CylinderGeometry(w,w,h*2,20).rotateX(Math.PI/2):
      p.type===6?new T.BoxGeometry(2*w,2*h,2*z):new T.SphereGeometry(w,16,12);
    const c=new T.Color(...p.rgba.slice(0,3)).convertSRGBToLinear();
    const alpha=p.rgba[3];
    const mat=new T.MeshStandardMaterial({color:c,roughness:.91,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1});
    const duplicate=/^starting_block|^active_lane|^dist_tick_(5|15)m|^finish_(laser_plane|tape)/.test(p.name);
    for(const dy of duplicate?side:[0]){
      const m=add(root,g,mat);
      m.position.fromArray(p.pos);m.position.y+=dy;
      if(/finish_laser_post_left|finish_beacon_left/.test(p.name))m.position.y+=1.22;
      m.quaternion.set(p.quat[1],p.quat[2],p.quat[3],p.quat[0]);
      m.receiveShadow=alpha===1;
    }
  }
  // Lane colors and distance labels are painted on top of the source track.
  const strip=new T.BoxGeometry(.018,.135,.001);
  const stripe=new T.BoxGeometry(39,.032,.001);
  const white=new T.MeshBasicMaterial({color:0xffefe2});
  for(const [i,y] of side.entries()){
    add(root,stripe,new T.MeshBasicMaterial({color:colors[i]})).position.set(16,y-.55,.005);
    for(let x=1;x<35;x++)if(x%5!==0)add(root,strip,white).position.set(x,y-.465,.005);
  }
  for(let x=0;x<=30;x+=5){
    const tex=document.createElement('canvas');
    tex.width=256;tex.height=100;
    const g=tex.getContext('2d');
    g.fillStyle='#ffece1';g.font='bold 84px Arial';g.textAlign='center';
    g.fillText(x+' m',128,80);
    const map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;
    const m=add(root,new T.PlaneGeometry(.98,.38),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    m.position.set(x,-.99,.007);
  }
}

function athletes(root,{names,parts}){
  const bodies=side.map(()=>names.map(()=>{const body=new T.Group();root.add(body);return body}));
  const white=new T.MeshStandardMaterial({color:0xe0e6e8,metalness:.13,roughness:.43});
  const dark=new T.MeshStandardMaterial({color:0x212e3c,metalness:.25,roughness:.4});
  const visor=new T.MeshStandardMaterial({color:0x152437,metalness:.42,roughness:.25});
  const accents=colors.map(color=>new T.MeshStandardMaterial({color,roughness:.46,metalness:.15}));
  for(const p of parts){
    if(!p.body)continue;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(p.vertices,3));
    geo.setIndex(new T.BufferAttribute(p.indices,1));geo.computeVertexNormals();
    const body=names[p.body],bright=p.rgba[0]>.4;
    for(const [i,b] of bodies.entries()){
      const material=/shoulder_pitch|ankle_roll/.test(body)?accents[i]:
        bright?white:body==='torso_link'?visor:dark;
      const m=add(b[p.body],geo,material);m.castShadow=true;
    }
  }
  return bodies;
}

export function scene(canvas,spec,signal,labels){
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const root=new T.Scene(),cam=new T.PerspectiveCamera(31,1,.03,90),up=new T.Vector3(0,0,1);
  cam.up.copy(up);root.background=new T.Color(0xc1e2f2);
  root.fog=new T.Fog(0xcce5ed,8,25);
  const sky=new T.HemisphereLight(0xf1fbff,0xffd4c0,1.45);
  sky.position.set(0,0,10);
  const sun=new T.DirectionalLight(0xfff9e9,2.25);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00019;sun.shadow.normalBias=.0012;
  Object.assign(sun.shadow.camera,{near:.3,far:15,left:-3.5,right:3.5,top:3.5,bottom:-3.5});
  const rim=new T.DirectionalLight(0xcdecff,.9);rim.position.set(-1,1,2);
  root.add(sun,sun.target,sky,rim);
  track(root,spec.parts);
  const bodies=athletes(root,spec),torso=spec.names.indexOf('torso_link');
  const orbit=new OrbitControls(cam,canvas);
  orbit.minDistance=1.65;orbit.maxDistance=27;orbit.maxPolarAngle=1.51;
  orbit.enablePan=false;
  let mode='follow',manual=false,frame=null,anchor=0,ready=false;
  const projection=new T.Vector3();
  function draw(){
    if(!ready||signal.aborted)return;
    renderer.render(root,cam);
    if(!frame)return;
    for(const [i,el] of labels.entries()){
      projection.copy(bodies[i][torso].position);projection.z+=.61;projection.project(cam);
      const x=50+50*projection.x,y=50-50*projection.y;
      el.hidden=projection.z>1||x<6||x>94||y<7||y>95;
      el.style.left=x+'%';el.style.top=y+'%';
    }
  }
  function update(){
    if(!frame)return;
    const {lanes}=frame;
    const a=lanes[0].status.x,b=lanes[1].status.x;
    const gap=Math.min(2.4,Math.abs(a-b));
    const x=Math.max(a,b)-gap/2 + Math.min(1.2,Math.max(0,Math.abs(a-b)-2.4)*.35);
    const wide=Math.max(1,1.35/cam.aspect);
    const point=new T.Vector3(x+.12,.61,.69);
    sun.position.set(x+2,-3.2,6);sun.target.position.set(x,.61,0);
    if(manual){
      cam.position.x+=x-anchor;orbit.target.x+=x-anchor;
    }else{
      const delta=mode==='rear'?[-4.45,-.78,1.31]:mode==='top'?[-.01,-.8,6.4]:
        mode==='side'?[.95,-4.6,1.95]:[2.94,-3.69,1.08];
      if(mode==='top')point.z=0;
      orbit.target.copy(point);
      cam.position.set(...delta).multiplyScalar(wide*(1+Math.max(0,gap-1)*.07)).add(point);
    }
    anchor=x;orbit.update();draw();
  }
  orbit.addEventListener('start',()=>manual=true);
  orbit.addEventListener('change',()=>{if(manual)draw()});
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||signal.aborted)return;
    renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();ready=true;update();
  }
  const observer=new ResizeObserver(size);observer.observe(canvas);size();
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();sun.shadow.dispose();
    const used=new Set();
    root.traverse(o=>{
      for(const obj of [o.geometry,o.material?.map,o.material])if(obj&&!used.has(obj)){obj.dispose();used.add(obj)}
    });
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {
    set(v){mode=v;manual=false;update()},
    render(lanes){
      if(frame?.lanes===lanes)return;
      frame={lanes};
      for(const [i,{pose}] of lanes.entries()){
        const rig=bodies[i];
        for(let b=1;b<rig.length;b++){
          const offset=rig.length*3+4*b;
          rig[b].position.fromArray(pose,3*b);rig[b].position.y+=side[i];
          rig[b].quaternion.set(pose[offset+1],pose[offset+2],pose[offset+3],pose[offset]);
        }
      }
      update();
    }
  };
}
