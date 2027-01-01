import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const tau=Math.PI*2;
const orange=0xff681d,teal=0x39ffc7;

export function scene(element,onPick,signal){
  const root=new T.Scene();
  root.background=new T.Color(0x1b3344);
  root.fog=new T.FogExp2(0x283f50,.005);
  const camera=new T.OrthographicCamera(-17,17,12,-12,.1,160);
  camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  const canvas=renderer.domElement;
  element.prepend(canvas);
  const controls=new OrbitControls(camera,canvas);
  controls.minZoom=.58;
  controls.maxZoom=5;
  controls.minPolarAngle=.02;
  controls.maxPolarAngle=1.51;
  controls.enablePan=true;
  controls.zoomToCursor=true;
  const hemi=new T.HemisphereLight(0xebf6ff,0x8d8580,1.95);
  hemi.position.set(0,0,3);
  const sun=new T.DirectionalLight(0xfff1e5,3.5);
  sun.position.set(-8,-14,15);
  const rim=new T.DirectionalLight(0x9cd8ff,2.8);
  rim.position.set(3,9,6);
  root.add(sun,hemi,rim);
  const metal=color=>new T.MeshStandardMaterial({color,roughness:.54,metalness:.14});
  const flat=color=>new T.MeshBasicMaterial({color});
  const stage=new T.Group();
  root.add(stage);
  function mesh(group,geo,material,x=0,y=0,z=0){
    const part=new T.Mesh(geo,material);
    part.position.set(x,y,z);group.add(part);return part;
  }
  const cone=(top,bottom,h,edges=24)=>new T.CylinderGeometry(top,bottom,h,edges).rotateX(Math.PI/2);
  const disc=(r,h,edges)=>cone(r,r,h,edges);
  const pipe=(r,w=.027)=>new T.TorusGeometry(r,w,5,44);
  mesh(root,disc(81,.18,64),flat(0x192c39),0,0,-.105);
  const grid=new T.GridHelper(88,44,0x345262,0x294453);
  grid.rotation.x=Math.PI/2;root.add(grid);
  mesh(root,pipe(19,.028),flat(0x60899c));
  for(const r of [5,10,15])mesh(root,pipe(r,.018),flat(0x335368));
  const marker=flat(0x5b7d8d),square=new T.BoxGeometry(.065,.7,.03);
  for(let i=0;i<60;i++){
    const a=tau*i/60;
    mesh(root,square,marker,18.55*Math.sin(a),18.55*Math.cos(a)).rotation.z=-a;
  }
  const routeGeo=new T.BufferGeometry();
  routeGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
  const route=new T.Line(routeGeo,new T.LineDashedMaterial({color:0xffb479,dashSize:.37,gapSize:.2,
    transparent:true,opacity:.88,depthTest:false}));
  route.frustumCulled=false;route.renderOrder=4;
  root.add(route);
  const halo=mesh(root,pipe(1.14,.042),flat(orange));
  halo.material.depthTest=false;halo.renderOrder=6;
  const label=element.querySelector('.chair-badge');
  const screen=new T.Vector3();
  const craft=[],pads=[];
  let current,azimuth,north=false;
  function disposeGroup(group){
    const g=new Set(),m=new Set();
    group.traverse(obj=>{if(obj.geometry)g.add(obj.geometry);if(obj.material)m.add(obj.material)});
    for(const geo of g)geo.dispose();
    for(const mat of m)mat.dispose();
    group.clear();
  }
  function reset({angle,n,pads:locations}){
    disposeGroup(stage);
    pads.length=craft.length=0;
    const gray=metal(0x8298a2),cream=metal(0xfffaf0),coal=metal(0x253045),white=flat(0xe0f2e8);
    const base=disc(1.5,.16,40),neck=cone(1.44,.64,.24),foot=cone(.62,1.32,.42);
    const led=pipe(1.38,.055),stripe=pipe(.97,.022),bar=new T.BoxGeometry(.13,1.09,.02);
    for(const [x,y,z] of locations){
      const p=new T.Group();stage.add(p);p.position.set(x,y,z);
      const ring=flat(0x89c8dc),color=metal(0x486779);
      mesh(p,base,color,0,0,-.085);
      mesh(p,neck,coal,0,0,-.28);
      mesh(p,disc(.38,z,14),gray,0,0,-z/2-.17);
      mesh(p,foot,coal,0,0,-z+.14);
      mesh(p,led,ring,0,0,.012);
      mesh(p,stripe,white,0,0,.008);
      for(const s of [-1,1])mesh(p,bar,white,s*.33,0,.012);
      mesh(p,bar,white,0,0,.012).rotation.z=Math.PI/2;
      p.children.at(-1).scale.y=.68;
      pads.push({ring,color});
    }
    const body=disc(.365,1.66),top=cone(.06,.37,.67),belt=disc(.38,.27),skirt=cone(.23,.36,.23);
    const fin=new T.BoxGeometry(.11,.13,.91);
    const engine=cone(.17,.24,.22),flame=cone(.18,.015,1);
    const exhaust=flat(0xffbf69);
    const shadowMat=new T.MeshBasicMaterial({color:0x12212a,transparent:true,opacity:.56,depthWrite:false});
    const blob=new T.CircleGeometry(.65,16);
    for(let i=0;i<n;i++){
      const rocket=new T.Group();rocket.userData.rocket=i;
      stage.add(rocket);
      const color=metal(0x61b6dd);
      mesh(rocket,body,cream);
      mesh(rocket,top,color,0,0,1.15);
      mesh(rocket,belt,coal,0,0,.52);
      mesh(rocket,belt,color,0,0,-.55);
      mesh(rocket,skirt,coal,0,0,-.94);
      mesh(rocket,engine,gray,0,0,-1.075);
      for(let j=0;j<4;j++){
        const arm=new T.Group();
        rocket.add(arm);arm.rotation.z=j*Math.PI/2;
        mesh(arm,fin,color,.485,0,-.843).rotation.y=-.44;
      }
      const plume=mesh(rocket,flame,exhaust),shadow=mesh(stage,blob,shadowMat);
      craft.push({rocket,color,plume,shadow});
    }
    azimuth=angle;
    home(false);
  }
  function home(top=false){
    north=top;
    controls.target.set(0,0,5.25);
    const angle=top ? .01 : 1.015,bearing=top?0:azimuth;
    camera.position.set(Math.sin(angle)*Math.sin(bearing),-Math.sin(angle)*Math.cos(bearing),Math.cos(angle));
    camera.position.multiplyScalar(58).add(controls.target);
    camera.zoom=1;
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function draw(){
    if(!current||signal.aborted)return;
    const {snapshot:s,selected:i,target:j}=current;
    halo.position.copy(craft[i].rocket.position);
    halo.quaternion.copy(camera.quaternion);
    const gap=Math.round(1.65*element.clientHeight*camera.zoom/(camera.top-camera.bottom))+4;
    label.style.setProperty('--marker-offset',gap+'px');
    route.visible=j>=0&&s.landed[i]<0;
    if(route.visible){
      routeGeo.attributes.position.array.set(halo.position.toArray());
      const site=stage.children[j].position;
      routeGeo.attributes.position.array.set(site.toArray(),3);
      routeGeo.attributes.position.needsUpdate=true;
      route.computeLineDistances();
    }
    renderer.render(root,camera);
    screen.copy(halo.position).project(camera);
    label.style.left=(screen.x*.5+.5)*100+'%';
    label.style.top=(.5-screen.y*.5)*100+'%';
    label.hidden=Math.max(Math.abs(screen.x),Math.abs(screen.y))>.97;
  }
  function paint(snapshot,selected,target){
    current={snapshot,selected,target};
    const {q,ctrl,owners,pursuers,landed}=snapshot;
    for(let i=0;i<pads.length;i++){
      const active=i===target,full=owners[i]>=0;
      pads[i].ring.color.setHex(active?orange:full?teal:pursuers[i]>1?0xffc775:0x89c8dc);
      pads[i].color.color.setHex(full?0x20625b:active?0x985537:0x465b6b);
    }
    for(let i=0;i<craft.length;i++){
      const {rocket,color,plume,shadow}=craft[i];
      const j=7*i;
      rocket.position.fromArray(q,j);
      rocket.quaternion.set(q[j+4],q[j+5],q[j+6],q[j+3]);
      color.color.setHex(i===selected?orange:landed[i]>=0?teal:0x4db1eb);
      const power=ctrl[4*i];
      plume.visible=power>.01;
      plume.scale.z=power/14;
      plume.position.z=-1.15-plume.scale.z/2;
      shadow.position.set(q[j],q[j+1],.017);
    }
    draw();
  }
  const ray=new T.Raycaster(),cursor=new T.Vector2();
  let start;
  canvas.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY]},{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
    const r=canvas.getBoundingClientRect();
    cursor.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
    ray.setFromCamera(cursor,camera);
    const hit=ray.intersectObjects(craft.map(o=>o.rocket),true)[0];
    if(!hit)return;
    let group=hit.object;
    while(group.parent&&group.userData.rocket==null)group=group.parent;
    if(group.userData.rocket!=null)onPick(group.userData.rocket);
  },{signal});
  controls.addEventListener('change',draw);
  const observer=new ResizeObserver(()=>{
    const w=element.clientWidth,h=element.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const bound=Math.max(11.15,12.35*h/w);
    camera.top=bound;camera.bottom=-bound;
    camera.right=bound*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();
    draw();
  });
  observer.observe(element);
  signal.addEventListener('abort',()=>{
    observer.disconnect();controls.dispose();disposeGroup(root);renderer.dispose();
  },{once:true});
  return {reset(state){current=null;reset(state)},paint,home,top:()=>!north};
}
