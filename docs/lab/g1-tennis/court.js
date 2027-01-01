// Every link is drawn in its compiled local frame and transformed by
// MuJoCo's xpos/xquat. Overlays never enter either player's observation.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {read,decoder} from './core.js';

const point=(...v)=>new T.Vector3(...v);
const team=[0xecff73,0xff855a,0x7dbdff];
const plain=(color,options={})=>new T.MeshBasicMaterial({color,...options});
const paint=(color,roughness=.65,metalness=.08)=>new T.MeshStandardMaterial({color,roughness,metalness});
const ring=(r,w,mat)=>new T.Mesh(new T.RingGeometry(Math.max(0,r-w),r,96),mat);
function unitree(data){
  const size=new DataView(data.buffer,data.byteOffset).getUint32(0,true),offset=size+4;
  const objects=JSON.parse(decoder.decode(data.subarray(4,offset)));
  const library=new Map();
  for(const [name,{n,f,c,s,start}] of Object.entries(objects)){
    const p=offset+start,indices=p+6*n;
    const xyz=new Int16Array(data.slice(p,indices).buffer),pos=new Float32Array(n*3);
    for(let i=0;i<pos.length;i++)pos[i]=xyz[i]*s[i%3]+c[i%3];
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    g.setIndex(new T.BufferAttribute(new Uint16Array(data.slice(indices,indices+6*f).buffer),1));
    g.computeVertexNormals();
    library.set(name,g);
  }
  return library;
}
function mark(radius,color){
  const g=new T.Group();
  const dot=ring(.092,.092,plain(0xffffff)),edge=ring(.16,.072,plain(color));
  // The translucent disk highlights the assigned error threshold. The
  // rectangular court boundary still applies where the two overlap.
  const region=ring(radius,radius,plain(color,{transparent:true,opacity:.135,depthWrite:false}));
  region.position.z=-.002;
  g.add(dot,edge,ring(.36,.023,plain(color)),region);
  g.userData.region=region;
  const a=[];
  for(let i=0;i<68;i++){
    for(const j of [i,i+.55]){
      const t=j*Math.PI/34;
      a.push(radius*Math.cos(t),radius*Math.sin(t),0);
    }
  }
  const boundary=new T.BufferGeometry();
  boundary.setAttribute('position',new T.Float32BufferAttribute(a,3));
  g.add(new T.LineSegments(boundary,new T.LineBasicMaterial({color,transparent:true,opacity:.88})));
  return g;
}
function meshNet(x,y,z){
  const a=[];
  for(let j=0;j<=82;j++)a.push(0,-y+2*y*j/82,-z,0,-y+2*y*j/82,z);
  for(let k=1;k<11;k++)a.push(0,-y,-z+2*z*k/11,0,y,-z+2*z*k/11);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(a,3));
  return new T.LineSegments(g,new T.LineBasicMaterial({color:0x152828,transparent:true,opacity:.6}));
}
function strings(){
  // The upstream collision disk has a 12 cm radius in the right wrist frame.
  const a=[];
  for(let i=-6;i<=6;i++){
    const u=i*.018,v=Math.sqrt(.12**2-u*u);
    a.push(u,-v,0,u,v,0,-v,u,0,v,u,0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(a,3));
  const o=new T.LineSegments(g,new T.LineBasicMaterial({color:0xfff6c8,transparent:true,opacity:.48}));
  o.position.set(.1025,-.004,.4);
  o.quaternion.set(0,-Math.SQRT1_2,Math.SQRT1_2,0);
  return o;
}
function ballTrail(){
  const g=new T.BufferGeometry(),v=new Float32Array(3*32),c=new Float32Array(3*32);
  const p=new T.BufferAttribute(v,3);
  for(let i=0;i<32;i++)c.set(new T.Color(0xeaff4a).multiplyScalar((1-i/32)**1.45).toArray(),i*3);
  g.setAttribute('position',p);g.setAttribute('color',new T.BufferAttribute(c,3));
  const line=new T.Line(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  line.frustumCulled=false;
  return {line,set(head,frames,index){
    let n=0,last=null;
    function visit(f){
      if(f.waiting||n>=32||last&&Math.hypot(...f.ball.map((v,j)=>v-last[j]))>1)return false;
      v.set(f.ball,n++*3);last=f.ball;
      return true;
    }
    if(visit(head))for(let i=index-1;i>=0&&visit(frames[i]);i--){}
    g.setDrawRange(0,n);p.needsUpdate=true;
  }};
}
function release(scene){
  const materials=new Set(),objects=new Set();
  scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)objects.add(o.geometry);if(o.material)materials.add(o.material)});
  materials.forEach(m=>m.dispose());objects.forEach(g=>g.dispose());
}
export async function layout(signal){
  const [a,b,c]=await Promise.all(['single.json','dual.json','geometry.bin'].map(n=>read(n,signal)));
  return {single:JSON.parse(a),dual:JSON.parse(b),meshes:unitree(c)};
}

export function court(canvas,layout,signal,manual){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.8));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.045,90);
  camera.up.set(0,0,1);
  scene.background=new T.Color(0x213234);
  scene.fog=new T.FogExp2(0x46696b,.022);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=2;controls.maxDistance=30;
  controls.maxPolarAngle=Math.PI*.49;
  const dome=new T.HemisphereLight(0xecf8ff,0x9bbaa6,1.8);
  dome.position.set(0,0,12);
  const sun=new T.DirectionalLight(0xfff5de,2.2);
  sun.position.set(-4,5,9);sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.2,far:27});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00016;sun.shadow.normalBias=.009;
  const rim=new T.DirectionalLight(0xd1e7ff,.68);rim.position.set(6,-3,1.8);
  scene.add(dome,sun,rim);
  // Add a dark surround beyond the exact 12 × 6.4 m court lines.
  const foundation=new T.Mesh(new T.PlaneGeometry(160,160),paint(0x173639));
  foundation.position.z=-.006;scene.add(foundation);
  for(const sign of [-1,1]){
    const wall=new T.Mesh(new T.BoxGeometry(.15,36,5.5),paint(0x1a393c));
    wall.position.set(sign*11,0,2.73);scene.add(wall);
    const rail=new T.Mesh(new T.BoxGeometry(.17,36,.025),plain(0x639f98));
    rail.position.set(sign*11,0,2.39);scene.add(rail);
    const foot=new T.Mesh(new T.BoxGeometry(.21,36,.32),paint(0x132827));
    foot.position.set(sign*11,0,.15);scene.add(foot);
    const strips=new T.InstancedMesh(new T.BoxGeometry(.09,.065,3),paint(0x122c31),141);
    for(let i=0;i<141;i++)strips.setMatrixAt(i,new T.Matrix4().makeTranslation(sign*10.92,(i-70)*.25,3.94));
    scene.add(strips);
  }
  const tracer=ballTrail(),floor=ring(.088,.088,plain(0x132126,{transparent:true,opacity:.54}));
  const halo=ring(.075,.029,plain(0xe7ff65,{transparent:true,opacity:.6,side:T.DoubleSide}));
  const ghost=ring(.11,.022,plain(0xffffff,{side:T.DoubleSide}));
  const landing=ring(.093,.093,plain(0xffffff));
  const error=new T.Mesh(new T.PlaneGeometry(1,.045),plain(0xffffff));
  error.frustumCulled=false;
  scene.add(floor,tracer.line,halo,ghost,landing,error);
  let mode,data,root,bodies,targets,angle='follow',rig,last;
  const mats={
    white:paint(0xd4dfed,.44,.26),carbon:paint(0x253040,.5,.3),face:paint(0x172335,.24,.44),
    red:paint(0xe65238),blue:paint(0x2462c1),strings:paint(0xf2eed2,.45,.22),
    whiteLine:paint(0xcce4d9,.92,0),post:paint(0x20333e),inner:paint(0x298273,.84,0),
    outer:paint(0x215959,.88,0),ball:plain(0xe5ff37)
  };
  function build(dual){
    if(root){scene.remove(root);release(root)}
    root=new T.Group();scene.add(root);mode=dual;
    data=layout[mode?'dual':'single'];
    bodies=data.name.body.map(()=>new T.Group());
    root.add(...bodies);
    rig={a:data.name.body.indexOf(mode?'p1_pelvis':'pelvis'),b:data.name.body.indexOf('p2_pelvis')};
    targets=[null,mark(dual?1.5:2.5,team[1])];
    if(mode)targets.push(mark(1.5,team[2]));
    root.add(...targets.slice(1));
    const body=data.name.body;
    for(const {name,b,p,q,mesh,type,s,rgb} of data.geoms){
      let o;
      if(name.includes('target_ring'))continue;
      if(mesh){
        if(mesh==="tennis_racket")bodies[b].add(strings());
        const mat=mesh==='tennis_racket'?mats.strings:mesh==='head_link'?mats.face:
          rgb[0]<.45||mesh.includes('rubber')?mats.carbon:mats.white;
        o=new T.Mesh(layout.meshes.get(mesh),mat);
      }else if(name==='tennis_net_geom')o=meshNet(...s);
      else if(type===2){
        o=new T.Mesh(new T.SphereGeometry(s[0],24,16),mats.ball);
        rig.ball=b;
      }else if(type===5){
        o=new T.Mesh(new T.CylinderGeometry(s[0],s[0],2*s[1],14).rotateX(Math.PI/2),mats.post);
      }else if(type===6){
        const mat=name==='court_outer'?mats.outer:name==='court_inner'?mats.inner:
          name.includes('jersey')?(body[b].startsWith('p1')?mats.red:mats.blue):mats.whiteLine;
        o=new T.Mesh(new T.BoxGeometry(2*s[0],2*s[1],2*s[2]),mat);
      }else continue;
      o.position.fromArray(p);
      o.quaternion.set(q[1],q[2],q[3],q[0]);
      o.castShadow=Boolean(mesh||name.startsWith('net_post')||name.endsWith('tape'));
      o.receiveShadow=true;
      bodies[b].add(o);
    }
    if(!Number.isInteger(rig.ball)||rig.a<0)throw Error('Incomplete tennis scene');
  }
  function render(){
    if(!last||signal.aborted)return;
    halo.quaternion.copy(camera.quaternion);ghost.quaternion.copy(camera.quaternion);
    const projected=camera.position.distanceTo(halo.position);
    halo.scale.setScalar(Math.max(.8,projected*.09));
    renderer.render(scene,camera);
  }
  function orient(){
    const R=camera.aspect;
    if(!last||angle==='orbit')return;
    const a=bodies[rig.a].position,b=mode?bodies[rig.b].position:a;
    const focus=controls.target,at=camera.position;
    const scale=Math.max(1,1.42/R);
    if(angle==='line'){
      focus.set(0,0,.52);at.set(-.05,-12*scale,6.4*scale);
      camera.fov=44;
    }else if(angle==='high'){
      focus.set(0,0,.1);at.set(0,-.08,14.3*scale);
      camera.fov=43;
    }else{
      const sign=(angle==='p2'&&mode)?-1:1;
      const y=sign===1?a.y:b.y;
      const z=last.head.ball[2];
      focus.set(-2.52*sign,.48*y,.74+Math.min(.27,Math.max(0,z-1)*.19));
      at.set(-sign*(6.73+1.08*scale),-sign*(1.22+.69*scale)+.71*y,2.22+.45*scale);
      camera.fov=41+Math.min(24,Math.max(0,scale-1)*24);
    }
    camera.updateProjectionMatrix();controls.update();
  }
  const resize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();orient();render();
  };
  const obs=new ResizeObserver(resize);
  obs.observe(canvas);resize();
  controls.addEventListener('start',()=>{angle='orbit';manual()});
  controls.addEventListener('change',()=>{if(angle==='orbit')render()});
  function show(dual,head,frames,index,highlight){
    if(dual!==mode)build(dual);
    last={head};
    const {pose,ball,goal,land,waiting}=head;
    bodies.forEach((o,i)=>{
      const k=bodies.length*3+4*i;
      o.position.fromArray(pose,i*3);
      o.quaternion.set(pose[k+1],pose[k+2],pose[k+3],pose[k]);
    });
    const atLand=land&&(head.st-land[0]<26||!!head.result);
    for(let i=1;i<targets.length;i++){
      const m=targets[i],loc=goal?.[0]===i?goal[1]:atLand&&i===land[1]?land[4]:head.anchors[i-1];
      m.visible=!!loc;
      m.userData.region.visible=goal?.[0]===i||!!atLand&&i===land[1];
      if(loc)m.position.set(loc[0],loc[1],.014);
    }
    bodies[rig.ball].visible=halo.visible=floor.visible=!waiting;
    halo.position.fromArray(ball);
    floor.position.set(ball[0],ball[1],.011);
    tracer.set(head,frames,index);
    landing.visible=error.visible=Boolean(atLand);
    if(atLand){
      const [,id,,[x,y],[u,v],,ok]=land;
      landing.position.set(x,y,.019);
      landing.material.color.setHex(ok?0xfffde0:0xff7044);
      error.material.color.copy(landing.material.color);
      error.position.set((x+u)*.5,(y+v)*.5,.018);
      error.rotation.z=Math.atan2(y-v,x-u);
      error.scale.x=Math.hypot(x-u,y-v);
    }
    ghost.visible=!!highlight;
    if(highlight)ghost.position.fromArray(highlight);
    orient();render();
  }
  signal.addEventListener('abort',()=>{
    obs.disconnect();controls.dispose();release(scene);
    sun.shadow.dispose();renderer.dispose();
  },{once:true});
  return {show,view(name){angle=name;orient();render()}};
}
