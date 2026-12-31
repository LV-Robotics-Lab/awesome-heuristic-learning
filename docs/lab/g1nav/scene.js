import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {point} from './ranges.js';

const vec=(...v)=>new T.Vector3(...v),mint=0x73eac5,amber=0xff7944,light=0x9bdbff;
const flat=(color,extra)=>new T.MeshBasicMaterial({color,...extra});
function ground(){
  return new T.Mesh(new T.PlaneGeometry(90,90),new T.ShaderMaterial({
    vertexShader:`varying vec2 v;
      void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      float lines(vec2 p) {
        vec2 w=max(fwidth(p),vec2(0.0001));
        vec2 a=abs(fract(p-.5)-.5)/w;
        return 1.-min(1.,min(a.x,a.y));
      }
      void main(){
        vec2 r=v-vec2(2.6,0.);
        float k=1.-smoothstep(2.,10.,length(r));
        float d=length(fract(v*2.+.5)-.5);
        float s=.038*lines(v)+.021*lines(2.*v)+.085*(1.-smoothstep(.014,.027,d));
        vec3 col=mix(vec3(.055,.079,.085),vec3(.154,.202,.21)+s,k);
        gl_FragColor=vec4(col,1.);
      }`
  }));
}
function matrix(a,i,x,y,z){
  return new T.Matrix4().set(a[i],a[i+1],a[i+2],x,a[i+3],a[i+4],a[i+5],y,a[i+6],a[i+7],a[i+8],z,0,0,0,1);
}
function body(scene,shapes){
  const links=Array.from({length:31},()=>new T.Group());
  const steel=new T.MeshStandardMaterial({color:0xe1eaf0,roughness:.43,metalness:.22});
  const shell=new T.MeshStandardMaterial({color:0x222e3d,roughness:.34,metalness:.36});
  const black=new T.MeshStandardMaterial({color:0x0c141b,roughness:.18,metalness:.20});
  for(const link of links){link.matrixAutoUpdate=false;scene.add(link)}
  for(const s of shapes){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(s.xyz,3));
    g.setIndex(new T.BufferAttribute(s.index,1));
    g.applyMatrix4(matrix(s.rot,0,...s.pos));
    g.computeVertexNormals();g.computeBoundingSphere();
    const m=new T.Mesh(g,/head|rubber|logo/.test(s.name)?black:s.color[0]>.5?steel:shell);
    m.castShadow=true;m.receiveShadow=true;
    links[s.body].add(m);
  }
  const selected=new T.Mesh(new T.SphereGeometry(.045,20,12),flat(amber,{depthTest:false,transparent:true,opacity:.9}));
  selected.renderOrder=6;scene.add(selected);
  return function(pose,joint){
    for(let i=1;i<links.length;i++){
      const link=links[i],j=i*3,k=93+9*i;
      link.visible=!!pose;
      if(!pose)continue;
      link.matrix.copy(matrix(pose,k,pose[j],pose[j+1],pose[j+2]));
      link.matrixWorldNeedsUpdate=true;
    }
    selected.visible=!!(pose&&joint);
    if(selected.visible)selected.position.fromArray(pose,joint*3);
  };
}

function clear(group){
  const gone=new Set();
  group.traverse(o=>{
    if(o.material)gone.add(o.material);
    if(o.geometry)gone.add(o.geometry);
  });
  gone.forEach(x=>x.dispose());group.clear();
}

function box(group,spec){
  const {center_xy:[x,y],half_xy:[a,b],yaw,z_top:hi,z_bottom:lo}=spec;
  const group3=new T.Group(),h=hi-lo,beam=lo>0;
  group3.position.set(x,y,(hi+lo)/2);group3.rotation.z=yaw;group.add(group3);
  const main=new T.MeshStandardMaterial({color:beam?0xb99770:hi>.4?0x526b78:0xb9764b,
    metalness:.12,roughness:.72,transparent:true});
  const geo=new T.BoxGeometry(2*a,2*b,h);
  const block=new T.Mesh(geo,main);
  block.castShadow=block.receiveShadow=true;
  const outline=new T.LineSegments(new T.EdgesGeometry(geo),
    new T.LineBasicMaterial({color:hi>.4&&!beam?0x89a7b8:0xffcc88,transparent:true,opacity:.72}));
  group3.add(block,outline);
  const band=new T.Mesh(new T.BoxGeometry(2*a+.004,2*b+.004,Math.min(h*.19,.047)),flat(0xff9356,{transparent:true}));
  band.position.z=beam?-.5*h+.042:.5*h-Math.min(.072,h*.23);
  group3.add(band);
  if(beam){
    const pad=new T.Mesh(new T.PlaneGeometry(2*a,2*b),flat(amber,{transparent:true,opacity:.14,depthWrite:false}));
    pad.position.z=.004-(hi+lo)/2;group3.add(pad);
  }
  group3.updateMatrixWorld(true);
  const bound=new T.Box3().setFromObject(block),hit=vec();
  return (camera,pelvis,top)=>{
    const line=new T.Ray(camera,vec().subVectors(pelvis,camera).normalize());
    const fade=(top&&beam)||(line.intersectBox(bound,hit)&&hit.distanceTo(camera)<camera.distanceTo(pelvis));
    main.opacity=fade?.15:1;main.depthWrite=!fade;
    band.material.opacity=fade?.28:1;band.material.depthWrite=!fade;
    outline.material.opacity=fade?.33:.75;
  };
}

function waypoint(group,x,y){
  const pad=new T.Group();pad.position.set(x,y,.009);group.add(pad);
  const rim=new T.Mesh(new T.RingGeometry(.368,.4,72),flat(mint,{transparent:true}));
  const center=new T.Mesh(new T.CircleGeometry(.368,72),flat(mint,{transparent:true,opacity:.20,depthWrite:false}));
  const dot=new T.Mesh(new T.SphereGeometry(.044,20,14),flat(mint));
  dot.position.z=.018;
  const flag=new T.Mesh(new T.CylinderGeometry(.006,.006,.43,8),flat(mint));
  flag.rotation.x=Math.PI/2;flag.position.z=.215;
  const bead=new T.Mesh(new T.OctahedronGeometry(.075),flat(mint));bead.position.z=.46;
  pad.add(center,rim,dot,flag,bead);
  return (active,done)=>{
    rim.material.opacity=active?1:done?.66:.3;
    rim.material.color.set(active||done?mint:0xb0bdce);
    center.material.opacity=active?.21:done?.095:.032;
    flag.visible=bead.visible=active;dot.visible=done||active;
  };
}
function scanCloud(scene,color,n){
  const g=new T.BufferGeometry(),coords=new T.BufferAttribute(new Float32Array(n*3),3);
  g.setAttribute('position',coords);
  const pts=new T.Points(g,new T.PointsMaterial({color,size:.025,sizeAttenuation:true,
    depthWrite:false,transparent:true,opacity:.90}));
  pts.frustumCulled=false;pts.renderOrder=3;scene.add(pts);
  return (scan,kind,show)=>{
    pts.visible=!!(show&&scan?.[kind]);
    if(!pts.visible)return;
    let j=0;
    for(let i=0;i<scan[kind].mm.length;i++){
      const v=point(scan,kind,i);
      if(v)coords.setXYZ(j++,...v);
    }
    coords.needsUpdate=true;g.setDrawRange(0,j);
  };
}

export function stage(canvas,info,signal){
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
  const scene=new T.Scene(),level=new T.Group(),cam=new T.PerspectiveCamera(40,1,.04,80);
  cam.up.set(0,0,1);cam.position.set(-3,-4,2.5);
  const orbit=new OrbitControls(cam,canvas);orbit.enablePan=false;orbit.minDistance=1.6;orbit.maxDistance=18;
  orbit.maxPolarAngle=Math.PI*.49;orbit.minPolarAngle=.012;
  const sun=new T.DirectionalLight(0xfff3df,2.6),rim=new T.DirectionalLight(0xc4e4ff,1.75);
  sun.position.set(4.8,-5.5,8.8);sun.target.position.set(2.6,0,.5);rim.position.set(1,5,3.3);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{near:.2,far:17,left:-4.7,right:4.7,bottom:-4.7,top:4.7});
  sun.shadow.normalBias=.009;sun.shadow.bias=-.00038;
  const plane=ground(),shade=new T.Mesh(new T.PlaneGeometry(28,28),new T.ShadowMaterial({opacity:.43,depthWrite:false}));
  plane.position.z=-.002;
  scene.background=new T.Color(0x10171b);
  scene.add(plane,shade,level,sun,sun.target,rim,new T.HemisphereLight(0xe4f3ff,0x908b7d,1.68));
  const update=body(scene,info.shapes);
  const depth=scanCloud(scene,light,1872),lidar=scanCloud(scene,0xffb276,3072);
  const sampled=new T.Mesh(new T.SphereGeometry(.051,16,12),flat(0xfffb98,{depthTest:false,transparent:true}));
  sampled.visible=false;sampled.renderOrder=5;scene.add(sampled);
  const ray=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffffb0,transparent:true,opacity:.87}));
  ray.visible=false;ray.frustumCulled=false;scene.add(ray);
  const route=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({color:0xcdd9de,dashSize:.097,gapSize:.085,transparent:true,opacity:.78}));
  route.frustumCulled=false;scene.add(route);
  const track=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:amber}));
  track.frustumCulled=false;scene.add(track);
  const coords=new T.BufferAttribute(new Float32Array(3*5000),3);
  track.geometry.setAttribute('position',coords);
  const est=new T.Mesh(new T.RingGeometry(.089,.111,36),flat(light,{transparent:true,depthTest:false}));
  est.visible=false;est.renderOrder=4;scene.add(est);

  let lastLayout,boxes=[],goals=[],lastPath,lastScan,clouds,lastState,frame=0,camMode,peak=-1;
  const target=vec(),base=vec(),look=vec();
  function schedule(){
    if(frame||signal.aborted)return;
    frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted&&canvas.clientWidth)renderer.render(scene,cam)});
  }
  function aim(mode,home){
    if(!lastState)return;
    const a=mode==='map',b=mode==='body',s=lastState;
    target.set(s.goal[0],s.goal[1],.48);
    base.set(s.q[0],s.q[1],s.q[2]);
    if(a)look.set(2.68,0,.1);
    else if(b)look.copy(base);
    else {
      // Preserve room around the robot on tall screens and long routes.
      const lead=Math.min(1.36,cam.aspect*.70);
      look.copy(base).lerp(target,Math.min(.255,lead/Math.max(.1,base.distanceTo(target))));
    }
    if(home||camMode!==mode){
      const margin=Math.max(1,1.51/cam.aspect);
      if(a)cam.position.set(0,-.66,Math.max(8.6,10.7/cam.aspect));
      else if(b)cam.position.set(.82,-2.48,.73);
      else cam.position.set(-2.21,-3.1,1.91).multiplyScalar(Math.min(margin,1.35));
      cam.position.add(look);
    }else cam.position.add(vec().subVectors(look,orbit.target));
    orbit.target.copy(look);camMode=mode;orbit.update();shadeBoxes();
  }
  function shadeBoxes(){
    for(const fn of boxes)fn(cam.position,base,camMode==='map');
  }
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!(w*h))return;
    renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();aim(camMode,true);schedule();
  }
  orbit.addEventListener('change',()=>{shadeBoxes();schedule()});
  const resize=new ResizeObserver(size);resize.observe(canvas);
  signal.addEventListener('abort',()=>{
    resize.disconnect();orbit.dispose();cancelAnimationFrame(frame);
    sun.shadow.dispose();clear(scene);renderer.dispose();
    renderer.forceContextLoss();
  },{once:true});
  size();

  function receive(e){
    if(e.pos===79&&e.cycle===1)peak=-1;
    if(e.pos!==79&&e.pos!==96)return;
    const s=e.state,i=e.pos===79?e.cycle-1:e.cycle;
    if(i>=coords.count)return;
    coords.setXYZ(i,s.q[0],s.q[1],.019);peak=i;coords.needsUpdate=true;
  }
  function show(s,spec,mode,cloud,jointId,at){
    if(!s?.pose)return;
    const changed=spec!==lastLayout;
    if(changed){
      clear(level);lastLayout=spec;
      boxes=spec.boxes.map(o=>box(level,o));goals=spec.goals.map(x=>waypoint(level,...x));
    }
    goals.forEach((g,i)=>g(i===s.goalIndex&&i>=s.passed,i<s.passed));
    if(s.path!==lastPath){
      route.geometry.dispose();lastPath=s.path;route.visible=s.path.length>1;
      route.geometry=new T.BufferGeometry().setFromPoints(s.path.map(p=>vec(p[0],p[1],.013)));
      if(route.visible)route.computeLineDistances();
    }
    track.geometry.setDrawRange(0,Math.max(0,Math.min(peak+1,1+Math.floor((s.time+1e-7)/.02))));
    if(clouds!==cloud||s.frame!==lastScan||changed||s.scan!==lastState?.scan){
      depth(s.scan,'depth',cloud);lidar(s.scan,'lidar',cloud);lastScan=s.frame;clouds=cloud;
    }
    est.visible=at===57;
    if(est.visible)est.position.set(s.estimate[0],s.estimate[1],.035);
    update(s.pose,jointId);
    lastState=s;
    aim(mode,changed);schedule();
  }
  function highlight(s,p){
    sampled.visible=ray.visible=!!(p&&s?.scan);
    if(ray.visible){
      sampled.position.fromArray(p);ray.geometry.dispose();
      ray.geometry=new T.BufferGeometry().setFromPoints([vec(...s.scan.origin),vec(...p)]);
    }
    schedule();
  }
  return {show,receive,highlight,home:()=>aim(camMode,true)};
}
