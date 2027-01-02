import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// The visualizer knows the physical geometry. The learner has only the shuffled readings.
const V=(...coords)=>new T.Vector3(...coords);
const faces='URFDLB';
export const palette=['#f5eee0','#f25669','#21cca1','#f7d154','#ff8538','#3988ec'];
export const colorIndex=x=>faces.includes(x)?faces.indexOf(x):Number(x);
const axis={U:V(0,1,0),R:V(1,0,0),F:V(0,0,1),D:V(0,-1,0),L:V(-1,0,0),B:V(0,0,-1)};
const layout=Array.from({length:54},(_,i)=>{
  const face=faces[Math.floor(i/9)],a=Math.floor(i%9/3)-1,b=i%3-1;
  const point={U:[b,1,a],R:[1,-a,-b],F:[b,-a,1],D:[b,-1,-a],L:[-1,-a,b],B:[-b,-a,-1]}[face];
  return {p:V(...point),n:axis[face]};
});
const angle=m=>(m.length===2?1:-1)*Math.PI/2;
export function afterTurn(state,m){
  const n=axis[m[0]],out=[];
  const rotate=v=>v.clone().applyAxisAngle(n,angle(m)).round();
  for(const [i,c] of layout.entries()){
    if(c.p.dot(n)!==1){out[i]=state[i];continue}
    const p=rotate(c.p),normal=rotate(c.n);
    const dest=layout.findIndex(d=>d.p.equals(p)&&d.n.equals(normal));
    if(dest<0)throw Error('Unknown surface');
    out[dest]=state[i];
  }
  return out.join('');
}
function rounded(w,r,depth,bevel){
  const s=w/2,shape=new T.Shape();
  shape.moveTo(-s+r,-s);shape.lineTo(s-r,-s);shape.quadraticCurveTo(s,-s,s,-s+r);
  shape.lineTo(s,s-r);shape.quadraticCurveTo(s,s,s-r,s);
  shape.lineTo(-s+r,s);shape.quadraticCurveTo(-s,s,-s,s-r);
  shape.lineTo(-s,-s+r);shape.quadraticCurveTo(-s,-s,-s+r,-s);
  const g=new T.ExtrudeGeometry(shape,{depth,bevelSegments:3,bevelSize:bevel,bevelThickness:bevel,curveSegments:6});
  g.translate(0,0,-depth/2);
  return g;
}
export function scene(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const world=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.1,70);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=controls.enableZoom=false;
  controls.rotateSpeed=.75;
  const solids=[],stickers=[],group=new T.Group();
  world.add(group);
  const dark=new T.MeshStandardMaterial({color:'#172124',metalness:.28,roughness:.47});
  const colors=palette.map(hex=>new T.MeshStandardMaterial({color:hex,metalness:.05,roughness:.33}));
  const block=rounded(.853,.06,.86,.058),tile=rounded(.81,.09,.022,.018);
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    const item=new T.Mesh(block,dark);
    const home=V(x,y,z);item.position.copy(home);group.add(item);solids.push({item,home});
  }
  for(const {p,n} of layout){
    const mount=solids.find(s=>s.home.equals(p));
    const patch=new T.Mesh(tile,dark);
    patch.position.copy(n).multiplyScalar(.495);
    patch.quaternion.setFromUnitVectors(V(0,0,1),n);
    mount.item.add(patch);stickers.push(patch);
  }
  const key=new T.DirectionalLight(0xfff7e9,1.65),rim=new T.DirectionalLight(0xd9eeff,1.8);
  key.position.set(3,8,4);rim.position.set(-6,3,-4);
  world.add(new T.HemisphereLight(0xffffff,0xceebff,1.85),key,rim);
  function draw(){renderer.render(world,camera)}
  function home(){camera.position.set(4.9,4.1,6.6);controls.target.set(0,0,0);controls.update();draw()}
  function resize(){
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const k=2.8/Math.min(w,h);
    camera.left=-k*w;camera.right=k*w;camera.top=k*h;camera.bottom=-k*h;
    camera.updateProjectionMatrix();draw();
  }
  const watcher=new ResizeObserver(resize);
  watcher.observe(canvas);controls.addEventListener('change',draw);
  resize();home();group.visible=false;
  function settle(state){
    for(const {item,home} of solids){item.position.copy(home);item.quaternion.identity()}
    group.visible=!!state;
    if(state)stickers.forEach((patch,i)=>{patch.material=colors[colorIndex(state[i])]});
    draw();
  }
  let frame=0,prior='',active;
  function update(e,ms){
    if(active===e)return;
    active=e;
    cancelAnimationFrame(frame);
    const start=prior;prior=e?.state||'';
    if(!start||!e?.motion||!ms||afterTurn(start,e.motion)!==e.state){settle(prior);return}
    settle(start);
    const n=axis[e.motion[0]],slice=solids.filter(s=>s.home.dot(n)===1);
    const then=performance.now();
    function rotate(now){
      const f=Math.max(0,(now-then)/ms);
      if(f>=1){settle(e.state);return}
      const a=angle(e.motion)*f*f*(3-2*f);
      for(const {item,home} of slice){
        item.position.copy(home).applyAxisAngle(n,a);
        item.quaternion.setFromAxisAngle(n,a);
      }
      draw();frame=requestAnimationFrame(rotate);
    }
    frame=requestAnimationFrame(rotate);
  }
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame);watcher.disconnect();controls.dispose();renderer.dispose();
    [block,tile,dark,...colors].forEach(x=>x.dispose());
  },{once:true});
  return {home,update};
}
