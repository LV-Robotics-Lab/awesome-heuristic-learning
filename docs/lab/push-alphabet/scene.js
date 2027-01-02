import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function remove(group){
  group.traverse(obj=>{
    obj.geometry?.dispose();
    obj.material?.dispose();
  });
  group.clear();
}
const point=([x,y])=>new T.Vector2(x,y);
const basic=color=>new T.MeshBasicMaterial({color});
function solid(color,roughness=.53,metalness=.09){
  return new T.MeshStandardMaterial({color,roughness,metalness});
}
function mesh(parent,geometry,material,x=0,y=0,z=0,cast=false){
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  obj.castShadow=cast;
  obj.receiveShadow=true;
  parent.add(obj);
  return obj;
}
function box(parent,size,material,...rest){
  return mesh(parent,new T.BoxGeometry(...size),material,...rest);
}
function disc(parent,r,color,z=.0008){
  return mesh(parent,new T.CircleGeometry(r,32),basic(color),0,0,z);
}
function ring(parent,r,thickness,color,z){
  return mesh(parent,new T.RingGeometry(r-thickness,r,48),basic(color),0,0,z);
}
function grid(parent){
  const sheet=box(parent,[1.6,1.8,.05],solid(0xdce5e5,.85,.01),0,.285,-.025);
  sheet.receiveShadow=true;
  for(let i=-35;i<=35;i++){
    const wide=i%4===0,w=wide?.00068:.00025;
    const tone=wide?0xb5c4c5:0xcdd8d8;
    box(parent,[1.6,w,.0001],basic(tone),0,.285+i*.025,.00005);
    if(Math.abs(i)<32)box(parent,[w,1.8,.0001],basic(tone),i*.025,.285,.00005);
  }
}
function hand(parent,index){
  // Exterior of the contact box matches PUSHER_HALF and PUSHER_TALL.
  const holder=new T.Group(),color=index?0xe95327:0x2464be;
  parent.add(holder);
  box(holder,[.0282,.022,.015],solid(0x263039,.65),0,0,.0075,true);
  box(holder,[.0282,.022,.003],solid(0xcad9d9,.32,.44),0,0,.0165,true);
  box(holder,[.0282,.022,.067],solid(color,.42,.17),0,0,.0515,true);
  box(holder,[.0282,.022,.005],solid(0x263039),0,0,.0875,true);
  for(const x of [-.01,.01])mesh(holder,new T.CylinderGeometry(.0015,.0015,.001,14).rotateX(Math.PI/2),
    solid(0xcad8d8,.3,.68),x,0,.09);
  disc(holder,.005,color,.0901);
  const shadow=ring(parent,.020,.00175,color,.00055);
  return {holder,shadow};
}
function block(parent,rings,thickness,goal,index,count){
  const shape=new T.Shape(rings[0].map(point));
  for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.map(point)));
  const half=thickness/2;
  // Chamfered edges keep the top and bottom faces at their simulated heights.
  const body=mesh(parent,new T.ExtrudeGeometry(shape,{depth:thickness-.0016,
    bevelEnabled:true,bevelThickness:.0008,bevelSize:.00065,bevelSegments:3})
    .translate(0,0,-half+.0008),solid(index<Math.ceil(count/2)?0x263fc0:0xffbd2c,.45,.07),0,0,0,true);
  const target=new T.Group();
  parent.add(target);
  target.position.set(goal[0],goal[1],.00024);target.rotation.z=goal[2];
  mesh(target,new T.ShapeGeometry(shape),basic(0x9dcdc1));
  for(const ring of rings){
    const coords=ring.map(([x,y])=>new T.Vector3(x,y,.00028));
    mesh(target,new T.TubeGeometry(path(coords),Math.max(32,coords.length*3),
      .00092,5,true),basic(0x248676));
  }
  return body;
}
function path(points){
  const track=new T.CurvePath();
  for(let j=1;j<points.length;j++)track.add(new T.LineCurve3(points[j-1],points[j]));
  return track;
}
export function studio(canvas,signal){
  const stage=new T.Scene(),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  stage.background=new T.Color(0xc8d6da);
  const scene=new T.Group();
  // Row coordinates are world +Y. Rotate the entire rig into reading order.
  scene.rotation.z=-Math.PI/2;stage.add(scene);
  grid(scene);
  const moving=new T.Group(),points=new T.Group();
  scene.add(moving,points);
  const light=new T.DirectionalLight(0xfff5df,2.1);
  light.position.set(-.31,-.47,.95);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-.59,right:.58,top:.56,bottom:-.55,near:.03,far:2.4});
  light.shadow.mapSize.set(1536,1536);light.shadow.normalBias=.0004;light.shadow.bias=-.00019;
  stage.add(light,new T.HemisphereLight(0xf9fdff,0xd0e5f4,1.55));
  const fill=new T.DirectionalLight(0xc9e2ff,.72);fill.position.set(.27,.5,.6);stage.add(fill);
  const camera=new T.OrthographicCamera(-.4,.4,.25,-.25,.005,5);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minZoom=.56;orbit.maxZoom=3.65;orbit.maxPolarAngle=1.36;orbit.enablePan=false;
  let geometry,hands=[],blocks=[],mode='tilt',current=null,shown=null;
  function draw(){if(geometry)renderer.render(stage,camera)}
  function fit(){
    const w=canvas.clientWidth||480,h=canvas.clientHeight||360;
    renderer.setSize(w,h,false);
    if(!geometry)return;
    const row=geometry.goals,maxY=Math.max(...row.map(g=>Math.abs(g[1]-.285)));
    const minWidth=Math.max(.68,2*maxY+.26);
    const v=Math.max(mode==='top'?.555:.50,minWidth*h/w),u=v*w/h;
    Object.assign(camera,{left:-u/2,right:u/2,top:v/2,bottom:-v/2});
    camera.updateProjectionMatrix();draw();
  }
  function home(next=mode){
    mode=next;
    camera.zoom=1;
    orbit.target.set(.285,.15,.016);
    camera.position.set(...(mode==='top'?[0,-.001,1]:[.012,-.29,1])).add(orbit.target);
    orbit.update();fit();
  }
  function prepare(layout){
    remove(moving);remove(points);geometry=layout;
    hands=[0,1].map(i=>hand(moving,i));
    blocks=[...layout.word].map((ch,i)=>block(moving,layout.shapes[ch],layout.thickness,layout.goals[i],i,layout.word.length));
    shown=current=null;
    home();
  }
  function render(e){
    if(!geometry||!e?.frame)return;
    const {b,hands:xyz}=e.frame;
    const changed=current!==e.frame||shown!==e.options;
    if(current!==e.frame){
      for(let i=0;i<blocks.length;i++){
        const k=7*i;
        blocks[i].position.set(b[k],b[k+1],b[k+2]-.75);
        blocks[i].quaternion.set(b[k+4],b[k+5],b[k+6],b[k+3]);
      }
      for(let k=0;k<2;k++){
        const [x,y,z]=xyz[k],{holder,shadow}=hands[k];
        holder.position.set(x,y,z-.75-.0177);shadow.position.set(x,y,.0007);
      }
      current=e.frame;
    }
    if(shown!==e.options){
      remove(points);shown=e.options;
      for(const [x,y] of e.options||[]){
        const r=ring(points,.007,.0028,0xff6c29,.002);
        r.position.set(x,y,.0019);
      }
    }
    if(changed)draw();
  }
  const observer=new ResizeObserver(fit);observer.observe(canvas);
  orbit.addEventListener('change',draw);
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();remove(scene);light.shadow.dispose();renderer.dispose();
  },{once:true});
  return {prepare,render,home};
}
