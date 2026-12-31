import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function geometry({type,size,mesh},meshes){
  const [x,y,z]=size;
  if(type===7){
    const {v,f}=meshes[mesh],g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(v,3));
    g.setIndex(new T.BufferAttribute(f,1));
    g.computeVertexNormals();
    return g;
  }
  if(type===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(type===5)return new T.CylinderGeometry(x,x,2*y,40).rotateX(Math.PI/2);
  if(type===4)return new T.SphereGeometry(1,40,20).scale(x,y,z);
  if(type===3)return new T.CapsuleGeometry(x,2*y,8,32).rotateX(Math.PI/2);
  if(type===2)return new T.SphereGeometry(x,36,18);
  throw Error('Unsupported NERO shape '+type);
}
function material({type,color,name,body}){
  const metal=type===7||body==='Nut'||body==='wrist_camera';
  const paint=new T.Color().setRGB(color[0],color[1],color[2],T.SRGBColorSpace);
  if(name==='table')paint.setHex(0x465556);
  if(type===7)paint.lerp(new T.Color(0x8391a3),.44);
  return new T.MeshStandardMaterial({color:paint,roughness:metal?.39:.73,metalness:metal?.24:.015,
    transparent:color[3]<1,opacity:color[3]});
}

// Small rulers on two edges help judge the travel of a displaced part.
// They are drawn outside the work area and never reach the wrist sensor.
function ruler(scene){
  const seg=[];
  for(let i=0;i<=90;i++){
    const y=i*.01-.45;
    seg.push(-.62,y,.0002,-.62+(i%10===0?.017:i%5===0?.011:.006),y,.0002);
  }
  for(let i=0;i<=60;i++){
    const x=i*.01-.60;
    seg.push(x,-.55,.0002,x,-.55+(i%10===0?.017:i%5===0?.011:.006),.0002);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(seg,3));
  scene.add(new T.LineSegments(g,new T.LineBasicMaterial({color:0xc9d4cb,transparent:true,opacity:.52})));
}

export function neroStage(view,initial){
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;canvas.className='robot-view';
  const camera=new T.PerspectiveCamera(34,1,.005,20);camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.065;controls.maxDistance=3;controls.maxPolarAngle=Math.PI*.54;
  controls.zoomToCursor=true;
  const button=document.createElement('button'),zh=document.documentElement.lang.startsWith('zh');
  button.className='nero-angle';button.type='button';
  view.prepend(canvas);view.append(button);

  const lamp=new T.DirectionalLight(0xfff9ee,2.2);
  lamp.position.set(-1.65,-.50,2.9);lamp.target.position.set(-.27,.02,.14);
  lamp.castShadow=true;lamp.shadow.mapSize.set(1024,1024);
  Object.assign(lamp.shadow.camera,{near:.3,far:5,left:-.79,right:.79,bottom:-.79,top:.79});
  lamp.shadow.normalBias=.00055;lamp.shadow.bias=-.00012;
  scene.add(lamp,lamp.target,new T.HemisphereLight(0xe2efff,0xc8bbad,1.48));
  const rim=new T.DirectionalLight(0xc4e1ff,1.94);
  rim.position.set(.7,1.6,1.35);scene.add(rim);
  // Draw the exact grip from the program's last proposal. This remains at
  // the planned location if the target moves, until Python cancels it.
  const target=new T.Group(),guide=new T.MeshBasicMaterial({color:0xff6b24,side:T.DoubleSide,depthTest:false,depthWrite:false,
    transparent:true,opacity:.93});
  const ring=new T.Mesh(new T.RingGeometry(.005,.007,28),guide);
  const tips=[-1,1].map(()=>new T.Mesh(new T.BoxGeometry(.0025,.02,.0001),guide));
  for(const obj of [ring,...tips]){obj.renderOrder=2;target.add(obj)}
  target.visible=false;scene.add(target);
  const shapes=[],fabrics=[];
  for(const shape of initial.shapes){
    if(shape.name==='floor')continue;
    const mesh=new T.Mesh(geometry(shape,initial.meshes),material(shape));
    mesh.castShadow=shape.name!=='table';mesh.receiveShadow=true;
    mesh.matrixAutoUpdate=false;
    scene.add(mesh);shapes.push([shape.i,mesh]);
  }
  ruler(scene);
  for(const part of initial.camera.cloth){
    const g=new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(part.faces,1));
    const pts=new T.BufferAttribute(new Float32Array(3*part.n),3);g.setAttribute('position',pts);
    const mat=material(part);mat.side=T.DoubleSide;
    const mesh=new T.Mesh(g,mat);
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    scene.add(mesh);fabrics.push([part,g,pts]);
  }
  const render=()=>renderer.render(scene,camera);
  let mode=0,manual=false;
  const wrist=new T.Vector3(-.34,.02,.16);
  const targets=[new T.Vector3(-.267,.025,.215),new T.Vector3(-.404,.079,.055),wrist];
  const ray=[[-.94,-.60,.63],[-.33,-.14,1],[-.60,-.65,.43]].map(v=>new T.Vector3(...v).normalize());
  function recenter(){
    const p=targets[mode],distance=[1.44,.97,.61][mode];
    controls.target.copy(p);
    camera.position.copy(p).addScaledVector(ray[mode],distance*Math.max(1,1.25/camera.aspect));
    camera.lookAt(p);controls.update();
  }
  function setAngle(m){
    manual=false;mode=m;
    button.textContent=(zh?['看桌面','跟随夹爪','全景']:['Desk','Follow','Full view'])[m];
    recenter();render();
  }
  function pose(frame){
    const {pos:p,rot:r,flex}=frame;
    for(const [i,m] of shapes){
      const a=9*i,b=3*i;
      m.matrix.set(r[a],r[a+1],r[a+2],p[b],r[a+3],r[a+4],r[a+5],p[b+1],
        r[a+6],r[a+7],r[a+8],p[b+2],0,0,0,1);
      m.matrixWorldNeedsUpdate=true;
    }
    for(const [{begin,n},g,pts] of fabrics){
      pts.array.set(flex.subarray(3*begin,3*(begin+n)));pts.needsUpdate=true;g.computeVertexNormals();
    }
    const {aim,stage}=frame.nero;
    target.visible=!!aim&&(frame.nero.proposing||['approach','align','descend','close'].includes(stage));
    if(target.visible){
      target.position.set(aim.xy[0],aim.xy[1],aim.z);
      target.rotation.z=Math.atan2(aim.axis[1],aim.axis[0]);
      tips[0].position.x=-aim.gap/2;tips[1].position.x=aim.gap/2;
    }
    if(frame.tip){
      wrist.fromArray(frame.tip);
      if(mode===2&&!manual)recenter();
    }
    render();
  }
  const redraw=()=>{if(manual)render()};
  controls.addEventListener('change',redraw);controls.addEventListener('start',()=>{manual=true});
  button.onclick=()=>setAngle((mode+1)%3);
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(w<2||h<2)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!manual)recenter();
    render();
  }
  const observer=new ResizeObserver(resize);observer.observe(view);resize();setAngle(0);
  return {pose,home:()=>setAngle(0),destroy(){
    observer.disconnect();controls.dispose();
    scene.traverse(o=>{o.shadow?.dispose();o.geometry?.dispose();o.material?.dispose()});
    renderer.dispose();renderer.forceContextLoss();canvas.remove();button.remove();
  }};
}
