import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

// The spring example uses Z up. Render (Y,Z,X) with the sheet centered at rest.
function square(){
  const face=[],edges=[],uv=[],xyz=[];
  for(let a=0;a<576;a++){
    const x=Math.floor(a/24),y=a%24;
    uv.push(x/23,y/23);xyz.push(.4*x/23,.4*y/23,0);
    if(x<23)edges.push(a,a+24);
    if(y<23)edges.push(a,a+1);
    if(x<23&&y<23){
      edges.push(a,a+25,a+1,a+24);
      face.push(a,a+24,a+25,a,a+25,a+1);
    }
  }
  return {face,edges,uv,xyz};
}
function sheet(m){
  const uv=Array.from(m.uv,x=>x/.39+.5),edges=[],seen=new Set();
  for(let i=0;i<m.face.length;i+=3){
    for(let j=0;j<3;j++){
      const a=m.face[i+j],b=m.face[i+(j+1)%3],k=Math.min(a,b)*1600+Math.max(a,b);
      if(!seen.has(k)){seen.add(k);edges.push(a,b)}
    }
  }
  return {uv,edges,face:Array.from(m.face),xyz:m.xyz};
}
function linen(){
  const tile=document.createElement('canvas');tile.width=tile.height=1024;
  const c=tile.getContext('2d');
  c.fillStyle='#29759c';c.fillRect(0,0,1024,1024);
  for(let i=0;i<1024;i+=128){
    c.fillStyle='#d0fffb29';c.fillRect(0,i,1024,64);
    c.fillStyle='#0c345134';c.fillRect(i,0,64,1024);
  }
  for(let i=0;i<1024;i+=4){
    c.fillStyle='#88effe33';c.fillRect(i,0,1,1024);
    c.fillStyle='#01183e30';c.fillRect(0,i,1024,1);
  }
  for(const [at,width,color] of [[5,10,'#184460'],[17,8,'#dbefdc'],[30,4,'#dbefdc'],[52,2,'#a0d5cf']]){
    c.lineWidth=width;c.strokeStyle=color;c.strokeRect(at,at,1024-at*2,1024-at*2);
  }
  const map=new T.CanvasTexture(tile);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function studio(canvas,mesh,signal,inspect){
  const sphere=!!mesh;
  const {face,xyz,edges,uv}=sphere?sheet(mesh):square();
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,5);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minZoom=.6;controls.maxZoom=6;
  controls.maxPolarAngle=Math.PI*.89;
  const draw=()=>{if(!signal.aborted)renderer.render(scene,camera)};
  function home(){
    controls.target.set(0,sphere?.116:-.138,sphere?0:-.055);
    camera.position.copy(controls.target).add(new T.Vector3(.62,sphere?.56:.47,1));
    camera.zoom=1;camera.updateProjectionMatrix();
    controls.update();draw();
  }
  home();
  controls.addEventListener('change',draw);
  const put=(geometry,material)=>{
    const object=new T.Mesh(geometry,material);scene.add(object);
    object.castShadow=object.receiveShadow=true;return object;
  };
  const color=c=>new T.MeshStandardMaterial({color:c,roughness:.57});
  const floor=sphere?0:-.465;
  scene.add(new T.HemisphereLight(0xf6fbff,0xc4d2dd,1.48));
  const light=new T.DirectionalLight(0xfff4df,2.35);
  light.position.set(-.8,1.5,.65);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-.7,right:.7,top:.7,bottom:-.7,near:.1,far:3.5});
  light.shadow.mapSize.set(1024,1024);light.shadow.normalBias=.0004;light.shadow.bias=-.00015;
  scene.add(light);
  const fill=new T.DirectionalLight(0xe2f4ff,1.3);fill.position.set(.3,.25,-1);scene.add(fill);
  const ground=put(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.27}));
  ground.rotation.x=-Math.PI/2;ground.position.y=floor;ground.castShadow=false;
  const grid=new T.GridHelper(2.4,48,0x69827f,0x768784);grid.position.y=floor+.00002;
  grid.material.transparent=true;grid.material.opacity=.21;scene.add(grid);
  if(sphere){
    const ball=put(new T.SphereGeometry(mesh.radius,64,40),color(0xd8642e));ball.position.fromArray(mesh.center);
  }else{
    const rod=put(new T.CylinderGeometry(.003,.003,.48,24),color(0x617678));rod.rotation.z=Math.PI/2;
    rod.position.set(0,0,-.207);
    for(const x of [-.2,.2]){
      const pin=put(new T.SphereGeometry(.009,20,14),color(0xff6729));pin.position.set(x,0,-.2);
      const line=put(new T.CylinderGeometry(.001,.001,1,8),color(0x81918c));line.position.set(x,.5,-.207);
    }
  }
  const positions=new T.BufferAttribute(new Float32Array(xyz.length),3).setUsage(T.DynamicDrawUsage);
  const surface=new T.BufferGeometry();
  surface.setAttribute('position',positions);surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2));surface.setIndex(face);
  const fabric=put(surface,new T.MeshStandardMaterial({
    map:linen(),roughness:.86,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1
  }));
  const links=new T.BufferGeometry();links.setAttribute('position',positions);links.setIndex(edges);
  const net=new T.LineSegments(links,new T.LineBasicMaterial({color:0xcff8ff,opacity:.25,transparent:true}));
  net.frustumCulled=false;scene.add(net);
  const neighbors=Array.from({length:xyz.length/3},()=>[]);
  for(let i=0;i<edges.length;i+=2){
    const a=edges[i],b=edges[i+1];
    neighbors[a].push(b);neighbors[b].push(a);
  }
  const patch=new T.Group();scene.add(patch);
  const point=new T.Mesh(new T.SphereGeometry(.005,14,10),new T.MeshBasicMaterial({color:0xff6a24}));
  patch.add(point);
  const spokes=Array.from({length:Math.max(...neighbors.map(a=>a.length))},()=>{
    const stick=new T.Mesh(new T.CylinderGeometry(.00082,.00082,1,6),new T.MeshBasicMaterial({color:0xffc048}));
    const dot=new T.Mesh(new T.SphereGeometry(.0024,10,8),new T.MeshBasicMaterial({color:0xffec9c}));
    patch.add(stick,dot);return {stick,dot};
  });
  const local=i=>new T.Vector3().fromBufferAttribute(positions,i);
  // Pins have no strain by themselves. Report the largest absolute fractional length change in the selected one-ring.
  const up=new T.Vector3(0,1,0);
  let selected=sphere?1100:372;
  function mark(){
    const a=local(selected);
    point.position.copy(a);
    let strain=0;
    spokes.forEach(({dot,stick},i)=>{
      const k=neighbors[selected][i];
      dot.visible=stick.visible=k!=null;
      if(k==null)return;
      const b=local(k),dir=b.clone().sub(a),l=dir.length();
      dot.position.copy(b);stick.position.copy(a).lerp(b,.5);
      stick.scale.y=l;stick.quaternion.setFromUnitVectors(up,dir.normalize());
      const rest=Math.hypot(uv[2*k]-uv[2*selected],uv[2*k+1]-uv[2*selected+1])*(sphere?.39:.4);
      strain=Math.max(strain,Math.abs(l/rest-1));
    });
    inspect(selected,neighbors[selected].length,strain);
  }
  let press;
  canvas.addEventListener('pointerdown',e=>press=[e.clientX,e.clientY],{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!press||Math.hypot(e.clientX-press[0],e.clientY-press[1])>4)return;
    const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObject(fabric,false)[0];if(!hit)return;
    const {a,b,c}=hit.face;
    selected=[a,b,c].sort((i,j)=>local(i).distanceTo(hit.point)-local(j).distanceTo(hit.point))[0];
    mark();draw();
  },{signal});
  const contacts=new T.BufferGeometry();
  contacts.setAttribute('position',positions);
  const hits=new T.Points(contacts,new T.PointsMaterial({size:3.4,color:0xffab43,sizeAttenuation:false,
    depthWrite:false,depthTest:false,transparent:true,opacity:.9}));
  hits.frustumCulled=false;hits.renderOrder=4;hits.visible=false;
  scene.add(hits);
  let reveal=false;
  function paint(data,loaded){
    contacts.setIndex(Array.from(loaded||[]));
    hits.visible=!!loaded?.length&&reveal;
    const x=data||xyz;
    let low=Infinity;
    for(let i=0;i<x.length;i+=3){
      const y=sphere?x[i+1]:x[i+2];
      low=Math.min(low,y);
      positions.setXYZ(i/3,sphere?x[i]:x[i+1]-.2,y,sphere?x[i+2]:x[i]-.2);
    }
    positions.needsUpdate=true;
    surface.computeVertexNormals();surface.computeBoundingSphere();
    mark();draw();return low;
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);
    const r=w/h,side=Math.max(sphere?.449:.65,(sphere?.57:.66)/r)/2;
    Object.assign(camera,{left:-side*r,right:side*r,top:side,bottom:-side});camera.updateProjectionMatrix();
    draw();
  }
  const watch=new ResizeObserver(resize);watch.observe(canvas);resize();
  signal.addEventListener('abort',()=>{
    watch.disconnect();controls.dispose();light.shadow.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    renderer.dispose();
  },{once:true});
  return {paint,home,showLoads(on){
    reveal=on;
    hits.visible=on&&!!contacts.index?.count;
    fabric.material.transparent=on;fabric.material.opacity=on?.39:1;
    fabric.material.depthWrite=!on;fabric.material.needsUpdate=true;
    draw();
  },grid(on){net.visible=on;draw()}};
}
