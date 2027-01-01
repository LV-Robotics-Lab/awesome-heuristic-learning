import * as T from '../vendor/three.module.min.js';
import {aircraft,pos,rot,add} from './airframe.js';
import {terrain} from './terrain.js';
import {overlays} from './overlays.js';
const V=(...v)=>new T.Vector3(...v);
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const tau=Math.PI*2;
function release(o){
  const seen=new Set();
  o.traverse(n=>{
    if(n.isInstancedMesh)n.dispose();
    if(n.geometry)seen.add(n.geometry);
    if(n.material){
      seen.add(n.material);
      if(n.material.map)seen.add(n.material.map);
    }
  });
  for(const a of seen)a.dispose();o.removeFromParent();
}

export function createScene(canvas,signal){
  const r=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'low-power'});
  r.localClippingEnabled=true;
  r.setPixelRatio(Math.min(2,devicePixelRatio||1));
  const w=new T.Scene(),eye=new T.PerspectiveCamera(46,1,.03,142);
  w.background=new T.Color(0xd6e5ec);
  w.fog=new T.FogExp2(0xd5e2e8,.034);
  const sun=new T.DirectionalLight(0xfff7df,2.45);
  sun.position.set(-5,10,-3);
  const rim=new T.DirectionalLight(0xcdeeff,1.06);rim.position.set(5,4,6);
  w.add(sun,rim,new T.HemisphereLight(0xe6f5ff,0xffedce,1.43));
  const clipping=new T.Plane();
  const agent=aircraft(w),other=aircraft(w,true),hints=overlays(w);
  const spots=[0x102e4a,0x523222].map(color=>{
    const g=new T.Group();w.add(g);
    for(let i=0;i<5;i++)add(g,new T.CircleGeometry(.21+i*.028,32),new T.MeshBasicMaterial({
      color,transparent:true,opacity:.055,depthWrite:false}),0,.012,0).rotation.x=-Math.PI/2;
    return g;
  });
  let cam='chase',azimuth=0,tilt=0,zoom=1,field,c,enabled=true,frame=0;
  let sx=0,sy=0,drag=-1;
  const repaint=()=>{
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)paint()});
  };
  function heading(a){
    const dir=V(1,0,0).applyQuaternion(rot(a));
    dir.y=0;return dir.normalize();
  }
  const size=new T.Vector2();
  function paint(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!c||!field||!width||!height||signal.aborted)return;
    if(r.getSize(size).x!==width||size.y!==height)r.setSize(width,height,false);
    const a=agent.body.position,camHeading=heading(c.pose);
    const focus=(c.tracking&&c.actor?other:agent).body.position;
    const center=cam==='other'?other.body.position:a;
    const fpv=cam==='pilot',overview=cam==='overhead',full=cam==='wide';
    eye.aspect=width/height;
    eye.fov=fpv?2*Math.atan(45/80)*180/Math.PI:overview?39:45;
    eye.near=fpv?.03:.055;eye.far=full?202:120;
    const rotate=dir=>dir.applyAxisAngle(V(0,1,0),azimuth);
    eye.up.set(0,1,0);
    if(fpv){
      const q=rot(c.pose);
      eye.up.applyQuaternion(q);
      eye.position.copy(a);eye.lookAt(a.clone().add(V(1,0,0).applyQuaternion(q)));
      clipping.setFromNormalAndCoplanarPoint(V(0,1,0),V(0,-1,0));
    }else{
      let dir=cam==='other'?heading(c.target):camHeading;
      let gap,pitch,point,shift=0;
      if(overview){
        dir=V(1,0,0);
        gap=14*zoom;pitch=1.505;point=focus.clone();
      }else if(full){
        dir=V(1,0,0);
        gap=Math.max(c.current[16]/eye.aspect,c.current[17])*(1.41*zoom);
        pitch=1.52;point=V(0,0,0);
      }else{
        if(cam==='path'&&c.nav)dir=pos(c.v.frame,12).sub(a).setY(0).normalize();
        const top=c.explore?.52:.535;
        gap=(cam==='path'?4:1.64)*zoom;
        pitch=top;
        point=center.clone();shift=gap*.31;
      }
      dir=rotate(dir);pitch=clamp(pitch+tilt,.055,Math.PI/2-.003);
      const pivot=point.clone().addScaledVector(dir,shift);
      eye.position.copy(point).addScaledVector(dir,-gap*Math.cos(pitch));eye.position.y+=gap*Math.sin(pitch);
      eye.lookAt(pivot);
      const normal=pivot.clone().sub(eye.position).normalize();
      const offset=full?-Math.max(c.current[18],12):overview?-Math.min(c.current[18],4):-.61;
      clipping.setFromNormalAndCoplanarPoint(normal,point.clone().addScaledVector(normal,offset));
    }
    eye.updateProjectionMatrix();
    w.fog.density=full?.005:overview?.018:.033;
    agent.body.visible=!fpv;
    r.render(w,eye);
  }
  function configure(g,f,cfg){
    if(field)release(field.group);
    field=terrain(w,g,f,cfg,clipping);
  }
  function render(next){
    c=next;field.move(c);
    agent.move(c.pose,c.motor[0],c.time);
    other.body.visible=spots[1].visible=c.tracking;
    if(c.tracking)other.move(c.target,c.motor[1],c.time);
    for(const [j,o] of [agent,other].entries()){
      const p=o.body.position;
      spots[j].position.set(p.x,0,p.z);
    }
    hints.draw(c,enabled);paint();
  }
  function camera(name){
    cam=name;azimuth=tilt=0;zoom=1;repaint();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(drag>=0||cam==='pilot')return;
    sx=e.clientX;sy=e.clientY;drag=e.pointerId;
    canvas.setPointerCapture(drag);
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(drag!==e.pointerId)return;
    azimuth+=(e.clientX-sx)*tau/Math.max(350,canvas.clientWidth);
    tilt=clamp(tilt+(e.clientY-sy)*.007,-1.4,1.43);
    sx=e.clientX;sy=e.clientY;repaint();
  },{signal});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,e=>{if(drag===e.pointerId)drag=-1},{signal});
  canvas.addEventListener('wheel',e=>{
    if(cam==='pilot'||e.ctrlKey||e.metaKey)return;
    e.preventDefault();zoom=clamp(zoom*Math.exp(.00135*e.deltaY),.42,2.6);repaint();
  },{signal,passive:false});
  const ro=new ResizeObserver(repaint);ro.observe(canvas);
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame);ro.disconnect();release(w);r.dispose();r.forceContextLoss();
  },{once:true});
  return {camera,render,configure,setHints(on){enabled=on;if(c)render(c)}};
}
