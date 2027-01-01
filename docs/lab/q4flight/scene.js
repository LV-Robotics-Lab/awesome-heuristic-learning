import * as T from '../vendor/three.module.min.js';
import {vehicle} from './vehicle.js';

const tau=Math.PI*2;
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const solid=color=>new T.MeshStandardMaterial({color,roughness:.82});
const ink=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide});
function mesh(owner,g,m){
  const obj=new T.Mesh(g,m);
  owner.add(obj);
  return obj;
}
function slots(owner,items,material){
  const shape=new T.InstancedMesh(new T.BoxGeometry(),material,items.length);
  const marker=new T.Object3D();
  for(const [i,[p,s,q,c]] of items.entries()){
    marker.position.fromArray(p);marker.scale.fromArray(s);
    if(typeof q==='number')marker.rotation.set(0,q,0);
    else if(q)marker.quaternion.fromArray(q);
    else marker.quaternion.identity();
    marker.updateMatrix();shape.setMatrixAt(i,marker.matrix);
    if(c!=null)shape.setColorAt(i,new T.Color(c));
  }
  owner.add(shape);return shape;
}

function hall(world,radius){
  const floor=mesh(world,new T.CircleGeometry(26,100),solid(0x31454f));
  floor.rotation.x=-Math.PI/2;
  for(const [r,w,c,y] of [[radius,2.5,0x415862,.002],[radius,.022,0x89b1b7,.004],
    [radius-1.22,.023,0x779a9f,.004],[radius+1.22,.023,0x779a9f,.004],[radius+1.38,.045,0xcb714a,.004],
    [radius-1.38,.045,0xcb714a,.004],[11.8,.03,0x71939b,.004],[17.8,.03,0x71939b,.004]]){
    const line=mesh(world,new T.RingGeometry(r-w/2,r+w/2,360),ink(c));
    line.rotation.x=-Math.PI/2;line.position.y=y;
  }
  const frame=[],light=[],signs=[];
  for(let i=0;i<64;i++){
    const a=i*tau/64,co=Math.cos(a),si=Math.sin(a);
    const pos=(r,y)=>[-co*r,y,si*r];
    frame.push([pos(19.7,2.8),[.035,5.6,1.939],a,i%2?0x263944:0x293e49],
      [pos(19.59,2.65),[.09,5.3,.046],a,0x1b2e3a],
      [pos(19.59,.44),[.095,.84,1.94],a,0x1d2a34],
      [pos(19.58,3.6),[.07,.16,1.94],a,0x1b2e3a]);
    light.push([pos(19.51,.94),[.02,.017,1.94],a,0x8ec5c4],
      [pos(19.51,3.4),[.03,.038,1.36],a,0xc6edeb],
      [pos(17.4,4.52),[.064,.035,1.32],a,0xd6f2ec],
      [pos(12.65,4.52),[.064,.035,.96],a,0xd6f2ec]);
    if(i%4===0)frame.push([pos(19.5,1.33),[.045,.54,.24],a,0xe97438]);
    for(let j=0;j<3;j++){
      const y=a+j*tau/192;
      for(const r of [radius-.78,radius+.78])
        signs.push([[-Math.cos(y)*r,.006,Math.sin(y)*r],[.035,.002,.22],y,j?0x9bbabf:0xe7b47f]);
    }
    if(i%4===0)signs.push([pos(radius,.009),[1.34,.002,.037],a,0xf1a35b]);
  }
  slots(world,frame,solid(0xffffff));slots(world,light,ink(0xffffff));slots(world,signs,ink(0xffffff));
  const mat=solid(0x203340);
  const roof=mesh(world,new T.CircleGeometry(25,96),mat);
  roof.rotation.x=Math.PI/2;roof.position.y=5.5;
}

function badges(){
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const g=c.getContext('2d');g.textAlign='center';g.textBaseline='middle';g.font='bold 74px monospace';
  for(let i=0;i<16;i++){
    const x=(i%8)*128,y=Math.floor(i/8)*128;
    g.fillStyle='#111f28';g.fillRect(x+6,y+18,116,92);g.fillStyle='#ffb26a';
    g.fillRect(x+6,y+17,116,6);g.fillStyle='#e3fbf6';g.fillText(String(i+1).padStart(2,'0'),x+64,y+69);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
  return t;
}

function portals(world,shape){
  const atlas=badges();
  const paint=solid(0xffffff);
  return shape.gates.map((g,i)=>{
    const frame=new T.Group();world.add(frame);
    slots(frame,g.parts.map((b,k)=>[b.p,b.size,b.q,k<2?0xf08739:k<4?0xffaf42:k===4?0x879fa4:0x203543]),paint);
    const plate=new T.PlaneGeometry(.106,.106);
    const uv=plate.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,(i%8+uv.getX(j))/8,(1-Math.floor(i/8)+uv.getY(j))/2);
    const panel=mesh(frame,plate,new T.MeshBasicMaterial({map:atlas,transparent:true,alphaTest:.1}));
    const side=g.tilt===0?-.295:-.345;
    panel.position.set(g.x+side*Math.cos(g.yaw),g.y+.126,g.z-side*Math.sin(g.yaw));
    panel.rotation.y=g.yaw+Math.PI;
    // Direction markings sit on the actual frame faces, never in the aperture.
    const marks=[];
    for(const s of [-1,1]){
      for(const x of [-.169,-.15,.15,.169]){
        const pos=vec(x,s*(shape.height+.018)*.5,-shape.depth*.505).applyQuaternion(new T.Quaternion().fromArray(g.q));
        marks.push([[pos.x+g.x,pos.y+g.y,pos.z+g.z],[.010,.0179,.0003],g.q,0x3e3428]);
      }
    }
    slots(frame,marks,ink(0xffffff));
    return frame;
  });
}
function release(root){
  const materials=new Set(),geometries=new Set(),textures=new Set();
  root.traverse(obj=>{
    if(obj.isInstancedMesh)obj.dispose();
    if(obj.geometry)geometries.add(obj.geometry);
    if(obj.material)materials.add(obj.material);
    if(obj.material?.map)textures.add(obj.material.map);
  });
  for(const x of [...materials,...geometries,...textures])x.dispose();
}

// Follow, gate and orbit views share the same measured pose. Drag around the
// flying vehicle or the whole circuit, wheel to zoom, double tap to reset.
export function createScene(canvas,shape,signal){
  const ren=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(35,1,.008,90),door=new T.OrthographicCamera(-1,1,1,-1,.01,40);
  const mist=new T.FogExp2(0x546675,.043);
  scene.background=new T.Color(0x273d49);scene.fog=mist;
  const hemi=new T.HemisphereLight(0xf2ffff,0xb3c4ce,1.85);
  const key=new T.DirectionalLight(0xffedda,2.25);
  const rim=new T.DirectionalLight(0xc8ebff,1.18);
  key.position.set(1,3,2);rim.position.set(-2,1,-2);
  scene.add(hemi,key,rim);
  const stadium=new T.Group();scene.add(stadium);
  hall(stadium,shape.radius);
  const model=vehicle(shape);scene.add(model.body);
  let doors=portals(scene,shape);
  const trace=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x82ede2,transparent:true,opacity:.62}));
  const trail=new T.BufferAttribute(new Float32Array(3*56),3);trace.frustumCulled=false;
  trace.geometry.setAttribute('position',trail);scene.add(trace);
  const marker=mesh(scene,new T.RingGeometry(.15,.23,48),ink(0x80fff1));marker.material.depthTest=false;
  marker.renderOrder=2;
  const focus=new T.Group();scene.add(focus);
  const point=new T.MeshBasicMaterial({color:0x66ffe2,depthTest:false,depthWrite:false});
  const ptr=mesh(focus,new T.SphereGeometry(.00165,10,8),point);
  const halo=mesh(focus,new T.RingGeometry(.012,.0136,48),point);
  halo.material.side=T.DoubleSide;ptr.renderOrder=12;halo.renderOrder=11;
  let camera='follow',yaw=0,pitch=.24,zoom=1,show=false,dragging,last,xsize=0,ysize=0;
  const pos=vec(),target=vec(),fwd=vec(),offset=vec();
  const map=document.createElement('div');
  map.className='q4-map';map.setAttribute('aria-hidden','true');canvas.after(map);
  const badges=shape.gates.map((_,i)=>{
    const el=document.createElement('i');
    el.textContent=String(i+1);map.append(el);return el;
  });
  const ghost=vec();
  function labelGates(w,h,passed,selected){
    for(const [j,g] of shape.gates.entries()){
      const el=badges[j];
      ghost.set(.8*g.x,g.y,.8*g.z).project(eye);
      el.hidden=Math.abs(ghost.x)>.96||Math.abs(ghost.y)>.96||ghost.z>1;
      if(el.hidden)continue;
      el.style.left=(1+ghost.x)*w/2+'px';
      el.style.top=(1-ghost.y)*h/2+'px';
      el.className=selected===j?'here':passed>j?'crossed':'';
    }
  }
  function render(){
    if(!last||signal.aborted)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<2||h<2)return;
    if(xsize!==w||ysize!==h){
      xsize=w;ysize=h;
      ren.setPixelRatio(Math.min(window.devicePixelRatio||1,2));ren.setSize(w,h,false);
    }
    const {frame:f,gate:i,record,collision,path,passed}=last,g=shape.gates[i];
    const wide=camera==='ring',slot=camera==='slot',ratio=w/h;
    pos.fromArray(f.p);
    const heading=Math.atan2(pos.z,-pos.x);
    const place=Math.hypot(pos.x-g.x,pos.z-g.z);
    const a=slot?g.yaw:heading;
    fwd.set(Math.sin(a),0,Math.cos(a));
    const nudge=slot?0:Math.max(0,Math.min(1,(place-.32)/1.35));
    const az=wide?yaw-.3:a+yaw+(ratio>1.4?.31:.14)*nudge;
    const elevation=wide?Math.min(1.52,pitch+.83):pitch*(.25+.75*nudge);
    const distance=(wide?Math.max(37,47/Math.min(1,ratio)):.83+Math.max(0,1.52-ratio)*.34)*zoom;
    const c=Math.cos(elevation);
    offset.set(-Math.sin(az)*distance*c,Math.sin(elevation)*distance,-Math.cos(az)*distance*c);
    target.copy(pos).addScaledVector(fwd,.20*nudge);
    target.y+=.008;
    if(wide)target.set(0,.55,0);
    eye.position.copy(target).add(offset);
    eye.aspect=ratio;eye.near=wide?.3:.008;eye.fov=wide?47:35;eye.far=wide?160:80;
    eye.lookAt(target);eye.updateProjectionMatrix();
    let active=eye;
    if(slot){
      const span=(g.tilt===90?.275:Math.max(.17,.24*Math.abs(Math.sin(g.roll))+.06))*zoom;
      const half=Math.max(span,.274*zoom/ratio);
      door.left=-half*ratio;door.right=half*ratio;door.top=half;door.bottom=-half;
      target.set(g.x,g.y,g.z);
      if(place>.9)target.lerp(pos,Math.min(1,(place-.9)/.7));
      door.position.copy(target).addScaledVector(fwd,-7);
      door.lookAt(target);door.updateProjectionMatrix();active=door;
    }
    for(let j=0;j<doors.length;j++){
      const b=shape.gates[j];
      const ahead=(pos.x-b.x)*Math.sin(b.yaw)+(pos.z-b.z)*Math.cos(b.yaw);
      const near=Math.hypot(pos.x-b.x,pos.z-b.z);
      // Avoid looking through the gate just passed when the chase camera trails behind it.
      doors[j].visible=wide||(slot?j===i:!(near<2.4&&ahead>.255));
    }
    stadium.visible=!slot;scene.fog=slot||wide?null:mist;
    model.update(f,show);
    marker.visible=wide;marker.position.copy(pos);marker.quaternion.copy(active.quaternion);
    marker.scale.setScalar(2.9*zoom);
    trace.visible=!slot&&path?.length>0;
    if(trace.visible){
      for(let j=0;j<path.length;j++)trail.setXYZ(j,...path[j]);
      trail.setXYZ(path.length,...f.p);trail.needsUpdate=true;trace.geometry.setDrawRange(0,path.length+1);
    }
    focus.visible=Boolean(record?.segment&&Math.abs(record.ms-f.ms)<.51&&!wide&&(show||collision));
    if(focus.visible){
      focus.position.fromArray(record.segment);
      focus.quaternion.copy(active.quaternion);
      point.color.setHex(collision?0xff4d36:0x83fff1);
    }
    ren.render(scene,active);
    map.hidden=!wide;
    if(wide)labelGates(w,h,passed,i);
  }
  function restore(){pitch=.24;yaw=0;zoom=1;render()}
  const on=(event,fn,extra={})=>canvas.addEventListener(event,fn,{signal,...extra});
  on('pointerdown',e=>{
    if(camera==='slot')return;
    canvas.setPointerCapture(e.pointerId);
    dragging={x:e.clientX,y:e.clientY,theta:yaw,phi:pitch};
  });
  on('pointermove',e=>{
    if(!dragging)return;
    yaw=dragging.theta+(e.clientX-dragging.x)*.009;
    pitch=Math.min(camera==='ring'?.68:1.38,Math.max(-.65,dragging.phi+(e.clientY-dragging.y)*.007));
    render();
  });
  on('lostpointercapture',()=>dragging=null);
  on('wheel',e=>{
    e.preventDefault();
    zoom=Math.min(2.4,Math.max(.56,zoom*Math.exp(e.deltaY*.001)));
    render();
  },{passive:false});
  on('dblclick',restore);
  const observer=new ResizeObserver(render);observer.observe(canvas);
  signal.addEventListener('abort',()=>{
    observer.disconnect();release(scene);ren.dispose();
  },{once:true});
  return {
    draw(packet){last=packet;render()},
    camera(name){camera=name;canvas.dataset.camera=name;restore()},
    hull(on){show=on;render()},
    change(spec){
      if(spec.height!==shape.height){
        for(const p of doors){scene.remove(p);release(p)}
        shape=spec;doors=portals(scene,shape);
      }
    }
  };
}
