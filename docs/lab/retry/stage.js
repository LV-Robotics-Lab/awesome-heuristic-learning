import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// All solid surfaces below are the boxes of workcell.xml, rigidly transformed
// by MuJoCo. The mint wireframe shows the judge's non-contact "interior" site.
export function stage(canvas,geometry,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.4,.4,.25,-.25,.01,6);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minZoom=.65;orbit.maxZoom=6;
  orbit.maxPolarAngle=Math.PI*.49;
  const soft=new T.HemisphereLight(0xf8fffc,0xd4c4ae,1.7);
  soft.position.set(0,0,1);
  const key=new T.DirectionalLight(0xfff4dc,2.15);
  key.position.set(.35,-.6,1.3);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.49,right:.49,top:.49,bottom:-.49,near:.1,far:3});
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0002;key.shadow.normalBias=.00055;
  const fill=new T.DirectionalLight(0xc7e4ff,1.05);
  fill.position.set(-.4,.25,.44);
  scene.add(soft,key,fill);

  const box=(half)=>new T.BoxGeometry(...half.map(x=>2*x));
  const edges=(parent,color,opacity)=>{
    const lines=new T.LineSegments(new T.EdgesGeometry(parent.geometry),new T.LineBasicMaterial({color,transparent:true,opacity}));
    parent.add(lines);
  };
  const bodies=geometry.geoms.map(({name,half,color})=>{
    const block=name==='block',table=name==='table';
    const metal=!name||['left','right','palm'].includes(name);
    const pigment=new T.Color().setRGB(...color.slice(0,3),T.SRGBColorSpace);
    const mat=new T.MeshStandardMaterial({color:pigment,metalness:metal?.32:.02,roughness:table?.92:.57});
    if(block){mat.emissive.set(0x4c0a00);mat.emissiveIntensity=.42}
    const mesh=new T.Mesh(box(half),mat);
    mesh.castShadow=!table;
    mesh.receiveShadow=true;
    edges(mesh,block?0x8a2b0d:metal?0xb6cbd6:0x243029,block?.56:metal?.29:.15);
    scene.add(mesh);
    return mesh;
  });
  const targetBox=box(geometry.goal.half);
  const target=new T.LineSegments(new T.EdgesGeometry(targetBox),new T.LineBasicMaterial({
    color:0x4effda,transparent:true,opacity:.75,depthTest:false,depthWrite:false
  }));
  targetBox.dispose();
  target.renderOrder=3;
  target.position.fromArray(geometry.goal.p);
  scene.add(target);
  // A millimetre scale on the pickup side gives the orange part a fixed reference.
  const ticks=[];
  for(let i=-6;i<=6;i++)ticks.push(.01*i,-.166,.00012,.01*i,-.166+(i%2?.004:.008),.00012);
  ticks.push(-.06,-.166,.00012,.06,-.166,.00012);
  const graticule=new T.BufferGeometry();
  graticule.setAttribute('position',new T.Float32BufferAttribute(ticks,3));
  scene.add(new T.LineSegments(graticule,new T.LineBasicMaterial({color:0x636054})));
  const marker=new T.Mesh(new T.RingGeometry(.003,.0045,32),new T.MeshBasicMaterial({color:0xbc4206}));
  scene.add(marker);
  const M=new T.Matrix4(),center=new T.Vector3();
  let width=0,height=0,state,mode='bench';
  const render=()=>{if(width&&height&&state)renderer.render(scene,camera)};
  const resize=()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(!width||!height)return;
    const half=Math.max(mode==='bench'?.21:.121,(mode==='bench'?.265:.14)*height/width);
    const w=half*width/height;
    Object.assign(camera,{left:-w,right:w,top:half,bottom:-half});
    camera.updateProjectionMatrix();renderer.setSize(width,height,false);render();
  };
  function focus(){
    if(mode==='grip'&&state){
      const [y,x,z]=state.pose.q;
      center.set(x,y,Math.max(.044,z*.56));
    }else if(mode==='bin')center.set(0,.12,.054);
    else center.set(-.049,0,.126);
    camera.position.add(center).sub(orbit.target);
    orbit.target.copy(center);orbit.update();
  }
  function preset(value){
    mode=value;
    camera.zoom=1;
    camera.position.copy(orbit.target).add(mode==='bench'?new T.Vector3(.6,-.82,.76):
      mode==='bin'?new T.Vector3(.33,-.44,.99):new T.Vector3(.33,-.75,.31));
    focus();resize();
  }
  function draw(e){
    state=e;
    const {x,R}=e.pose;
    bodies.forEach((mesh,i)=>{
      const k=9*i;
      mesh.position.fromArray(x,i*3);
      M.set(R[k],R[k+1],R[k+2],0,R[k+3],R[k+4],R[k+5],0,R[k+6],R[k+7],R[k+8],0,0,0,0,1);
      mesh.quaternion.setFromRotationMatrix(M);
    });
    target.material.color.set(e.verified!=null?0x39ff97:e.enter!=null?0xffe38d:0x7ceade);
    marker.visible=e.target!=null;
    marker.position.set((e.target||0)/1000,-.171,.0003);
    if(mode==='grip')focus();
    render();
  }
  preset('bench');
  orbit.addEventListener('change',render);
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();orbit.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    key.shadow.dispose();renderer.dispose();
  },{once:true});
  return {draw,preset};
}
