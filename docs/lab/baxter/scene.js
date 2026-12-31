import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {asset} from './engine.js';

const colors=[0x64edd1,0xffc44c],hot=0xff6748;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function fixed(obj,m){
  obj.matrixAutoUpdate=false;
  obj.matrix.copy(m);
  obj.matrixWorldNeedsUpdate=true;
}
function clear(group){
  const disposed=new Set();
  group.traverse(obj=>{
    for(const k of [obj.geometry,obj.material,obj.material?.map]){
      if(k&&!disposed.has(k)){disposed.add(k);k.dispose()}
    }
  });
  group.clear();
}
function solid(color,opts){
  return new T.MeshStandardMaterial({color,roughness:.52,metalness:.14,...opts});
}

function buildRobot(model,bin){
  const base=new T.Group(),nodes={base},art=[],cache=new Map();
  for(const [parent,name,i,M,...pieces] of model.joints){
    const link=new T.Group(),m=new T.Matrix4().fromArray(M);
    fixed(link,m);
    nodes[name]=link;
    nodes[parent].add(link);
    if(i>=0)art.push({link,i,m});
    for(const [key,vis] of pieces){
      const g=new T.Group();
      fixed(g,new T.Matrix4().fromArray(vis));
      link.add(g);
      if(Array.isArray(key)){
        g.add(new T.Mesh(new T.BoxGeometry(...key),solid(0x11242a)));
        continue;
      }
      if(!cache.has(key)){
        const part=new T.Group();
        for(const [offset,n,nf,r,h,b] of model.parts[key]){
          const geom=new T.BufferGeometry();
          geom.setAttribute('position',new T.BufferAttribute(new Float32Array(bin,offset,n*3),3));
          geom.setIndex(new T.BufferAttribute(new Uint16Array(bin,offset+n*12,nf*3),1));
          geom.computeVertexNormals();
          const color=new T.Color(r,h,b).addScalar(.011);
          part.add(new T.Mesh(geom,solid(color,{side:T.DoubleSide})));
        }
        cache.set(key,part);
      }
      g.add(cache.get(key).clone());
    }
  }
  const rotate=new T.Matrix4();
  function move(q){
    for(const {link,i,m} of art){
      link.matrix.multiplyMatrices(m,rotate.makeRotationZ(q[i]));
      link.matrixWorldNeedsUpdate=true;
    }
    base.updateMatrixWorld();
  }
  const tips=[nodes.left_gripper,nodes.right_gripper];
  const hands=()=>tips.map(o=>V().setFromMatrixPosition(o.matrixWorld));
  return {base,move,hands};
}

function shelf(group,p){
  const shapes=[];
  for(let i=0;i<p.length;i+=15){
    const x=p[i+12],y=p[i+13],z=p[i+14],o=new T.Group();
    o.position.fromArray(p,i);
    const m=new T.Matrix4().makeBasis(V().fromArray(p,i+3),V().fromArray(p,i+6),V().fromArray(p,i+9));
    o.quaternion.setFromRotationMatrix(m);
    const box=!!z;
    const geometry=box?new T.BoxGeometry(2*x,2*y,2*z):
      new T.CapsuleGeometry(x,2*y,8,20).rotateX(Math.PI/2);
    const panel=new T.Mesh(geometry,box?solid(0xb3c3c6,{transparent:true,opacity:.19,depthWrite:false,side:T.DoubleSide}):
      solid([0xe68a47,0xf0ba68,0x9eb1c7][i/15%3]));
    o.add(panel);
    let edge;
    if(box){
      edge=new T.LineSegments(new T.EdgesGeometry(geometry),new T.LineBasicMaterial({color:0xbcd4df,transparent:true,opacity:.54}));
      o.add(edge);
    }
    o.updateMatrix();group.add(o);
    shapes.push({inv:o.matrix.clone().invert(),x,y,z,panel,edge,base:panel.material.color.clone()});
  }
  return shapes;
}
// Localize geometric overlaps in the dense inspector pose. The planner can
// also reject a self-collision, so don't invent a shelf contact in that case.
function nearest(shapes,spheres,margin){
  let best=0,id=-1,hit=null;
  const v=V();
  for(const o of shapes)for(let j=0;j<spheres.length;j+=4){
    v.fromArray(spheres,j).applyMatrix4(o.inv);
    const x=Math.abs(v.x),y=Math.abs(v.y),z=Math.abs(v.z);
    const d=(o.z?Math.hypot(Math.max(0,x-o.x-margin),Math.max(0,y-o.y-margin),
      Math.max(0,z-o.z-margin)):Math.hypot(x,y,Math.max(0,z-o.y))-o.x-margin)-spheres[j+3];
    if(d<best){best=d;id=j/4;hit=o}
  }
  return {id,hit};
}
function globe(parent,color,r,opts={}){
  const obj=new T.Mesh(new T.SphereGeometry(r,24,16),new T.MeshBasicMaterial({color,...opts}));
  parent.add(obj);return obj;
}
function pathLines(g,robot,p,blocked){
  const paths=[[],[]],q=new Float32Array(14),n=p.length/14;
  if(n<2)return;
  // Piecewise linear in joint angles. Connecting Cartesian endpoints with
  // straight lines would falsely send the wrists through the shelves.
  for(let i=1;i<n;i++){
    const a=p.subarray((i-1)*14,i*14),b=p.subarray(i*14,(i+1)*14);
    let delta=0;
    for(let j=0;j<14;j++)delta=Math.max(delta,Math.abs(b[j]-a[j]));
    const steps=Math.max(1,Math.min(160,Math.ceil(delta/.06)));
    for(let k=i===1?0:1;k<=steps;k++){
      for(let j=0;j<14;j++)q[j]=a[j]+(b[j]-a[j])*k/steps;
      robot.move(q);
      robot.hands().forEach((v,s)=>{
        if(!paths[s].length||v.distanceToSquared(paths[s].at(-1))>1e-10)paths[s].push(v);
      });
    }
  }
  paths.forEach((points,i)=>{
    if(points.length<2)return;
    const color=blocked?hot:colors[i];
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),
      new T.LineDashedMaterial({color,dashSize:.024,gapSize:.02,transparent:true,opacity:.52,depthTest:false,depthWrite:false}));
    line.computeLineDistances();line.renderOrder=3;g.add(line);
    const curve=new T.CurvePath();
    for(let k=1;k<points.length;k++)curve.add(new T.LineCurve3(points[k-1],points[k]));
    const tube=new T.Mesh(new T.TubeGeometry(curve,Math.max(16,points.length*2),.005,6,false),
      new T.MeshBasicMaterial({color,transparent:true,opacity:blocked ? .73 : .93,depthWrite:false}));
    tube.renderOrder=2;g.add(tube);
  });
}
export async function stage(host,signal){
  const [j,b]=await Promise.all(['model.json','baxter.bin'].map(k=>asset(k,signal)));
  if(signal.aborted)return;
  const robot=buildRobot(JSON.parse(new TextDecoder().decode(j)),b);
  const world=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.04,40);
  const r=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const el=r.domElement;
  host.prepend(el);
  r.setPixelRatio(Math.min(2,devicePixelRatio||1));
  cam.up.set(0,0,1);
  const ctrl=new OrbitControls(cam,el);
  ctrl.enablePan=false;ctrl.minDistance=.65;ctrl.maxDistance=9;ctrl.maxPolarAngle=Math.PI*.61;
  const ambient=new T.HemisphereLight(0xe0edff,0x939da8,1.55);
  ambient.position.set(0,0,3);world.add(ambient);
  for(const [x,y,z,c,i] of [[3,-3,5,0xfff5ed,2.1],[-3,4,2,0xc1deff,2.4],[1,4,1,0xd5efff,.7]]){
    const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);world.add(l);
  }
  const grid=new T.GridHelper(18,72,0x607c7f,0x5a6868);
  grid.rotation.x=Math.PI/2;grid.position.z=-.94;
  grid.material.transparent=true;grid.material.opacity=.35;grid.material.depthWrite=false;
  world.fog=new T.FogExp2(0x1b2527,.115);
  world.add(grid,robot.base);
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),fade=ctx.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,'rgba(0,0,0,.63)');fade.addColorStop(.58,'rgba(0,0,0,.39)');fade.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128);
  const foot=new T.Mesh(new T.PlaneGeometry(1.42,1.29),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
  foot.position.set(0,0,-.932);world.add(foot);
  const rack=new T.Group(),path=new T.Group();world.add(rack,path);
  const skin=new T.InstancedMesh(new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({
    transparent:true,opacity:.31,depthWrite:false}),75);
  skin.frustumCulled=false;skin.visible=false;world.add(skin);
  const marker=globe(world,hot,1,{transparent:true,opacity:.8,depthWrite:false,depthTest:false});
  marker.renderOrder=5;
  const rings=colors.map(c=>{
    const ring=new T.Mesh(new T.TorusGeometry(.037,.005,8,32),new T.MeshBasicMaterial({color:c,
      depthTest:false,depthWrite:false,transparent:true,opacity:.95}));
    ring.renderOrder=6;world.add(ring);return ring;
  });
  const current=colors.map(c=>globe(world,c,.017,{transparent:true,opacity:.93,depthTest:false,depthWrite:false}));
  current.forEach(m=>m.renderOrder=7);
  let sceneData,shapes=[],lastP,latest,show=false,disposed=false,lastW=0,lastH=0;
  const render=()=>{
    if(!latest||disposed)return;
    for(const o of rings)o.quaternion.copy(cam.quaternion);
    r.render(world,cam);
  };
  function home(draw=true){
    ctrl.target.set(sceneData?.obstacles.length===225 ? .72 : .40,0,.12);
    const wide=sceneData?.obstacles.length===225;
    const distance=Math.max(wide?3.48:3.24,(wide?4.25:3.97)/cam.aspect);
    cam.position.copy(V(-.425,-.89,.32).normalize().multiplyScalar(distance).add(ctrl.target));
    ctrl.update();if(draw)render();
  }
  function size(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h||disposed)return;
    cam.aspect=w/h;cam.updateProjectionMatrix();r.setSize(w,h,false);
    if(!lastH||Math.abs(w/h-lastW/lastH)>.24)home();
    lastW=w;lastH=h;render();
  }
  const resize=new ResizeObserver(size);resize.observe(host);size();
  ctrl.addEventListener('change',render);
  const m=new T.Matrix4();
  function paint(start,state,route){
    latest=state;
    if(start!==sceneData){
      clear(rack);shapes=shelf(rack,start.obstacles);
      robot.move(start.ends.subarray(14));robot.hands().forEach((v,i)=>rings[i].position.copy(v));
      const changed=sceneData?.obstacles.length!==start.obstacles.length;
      sceneData=start;
      if(changed)home(false);
    }
    const p=state.play?route:state.p;
    if(lastP!==p){
      clear(path);if(p)pathLines(path,robot,p,!!state.blocked);lastP=p;
    }
    robot.move(state.pose);robot.hands().forEach((v,i)=>current[i].position.copy(v));
    const s=state.spheres;
    const {id,hit}=state.contact?.hit||state.report?.hit?nearest(shapes,s,state.margin||0):{id:-1,hit:null};
    marker.visible=id>=0;
    if(id>=0){marker.position.fromArray(s,id*4);marker.scale.setScalar(s[id*4+3]+.003)}
    for(const o of shapes){
      o.panel.material.color.copy(o===hit?new T.Color(hot):o.base);
      if(o.edge){
        o.edge.material.color.setHex(o===hit?hot:0xbcd4df);o.edge.material.opacity=o===hit?1:.54;
        o.panel.material.opacity=o===hit ? .36 : .19;
      }
    }
    skin.visible=show;
    if(show){
      for(let k=0;k<75;k++){
        const a=k*4,z=s[a+3];
        skin.setMatrixAt(k,m.makeScale(z,z,z).setPosition(s[a],s[a+1],s[a+2]));
        skin.setColorAt(k,new T.Color(k===id?hot:k>=4&&k<=38?colors[0]:k>=40?colors[1]:0xd9edff));
      }
      skin.instanceMatrix.needsUpdate=true;skin.instanceColor.needsUpdate=true;
    }
    host.dataset.contact=String(id);
    render();
  }
  signal.addEventListener('abort',()=>{
    disposed=true;resize.disconnect();ctrl.dispose();skin.dispose();clear(world);r.dispose();
  },{once:true});
  return {paint,home,spheres(v){show=v}};
}
