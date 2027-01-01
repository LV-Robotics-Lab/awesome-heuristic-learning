import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const V=T.Vector3,up=new V(0,0,1);
const {sin,cos,PI}=Math,turn=PI/2;
const mix=(a,b,t)=>a+(b-a)*t;
const shortest=(a,b,t)=>a+Math.atan2(sin(b-a),cos(b-a))*t;
const graphite=0x29373c,trim=0x19292b,bone=0xe1e9e7,steel=0x718284,fire=0xff6235,sea=0x59d7bf;
const palette=[0xff8050,0xeac65d,0x62ddbd,0x85bfff];

// scene.py describes task objects and two gripper frames in mm, not robot links.
// Geometry below is only for drawing. No joint, contact or camera data goes back.
function body(model){
  const shapes=new Map(),materials=new Map(),textures=[];
  function geom(key,make){
    if(!shapes.has(key))shapes.set(key,make());
    return shapes.get(key);
  }
  function layer(parent,x=0,y=0,z=0){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  function mat(color){
    if(color.isMaterial)return color;
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
      color,roughness:color===steel?.28:.6,metalness:color===steel?.48:.09}));
    return materials.get(color);
  }
  function part(parent,geometry,color,x,y,z){
    const m=new T.Mesh(geometry,mat(color));m.position.set(x,y,z);
    m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function box(parent,color,x,y,z,a,b,h){
    const m=part(parent,geom('box',()=>new T.BoxGeometry()),color,x,y,z);
    m.scale.set(a,b,h);return m;
  }
  function tube(parent,color,x,y,z,r,h){
    const m=part(parent,geom('cyl',()=>new T.CylinderGeometry(1,1,1,32)),color,x,y,z);
    m.rotation.x=turn;m.scale.set(r,h,r);return m;
  }
  function strut(m,a,b){
    const d=b.clone().sub(a);
    m.position.copy(a).lerp(b,.5);m.scale.y=Math.max(.1,d.length());
    m.quaternion.setFromUnitVectors(new V(0,1,0),d.normalize());
  }
  function ball(parent,color,x,y,z,r){
    const m=part(parent,geom('ball',()=>new T.SphereGeometry(1,28,16)),color,x,y,z);
    m.scale.setScalar(r);return m;
  }
  function ring(parent,color,x,y,z,r,width){
    return part(parent,geom('ring'+r+'/'+width,()=>new T.TorusGeometry(r,width,8,48)),color,x,y,z);
  }
  function map(parent,w,h,z,draw){
    const canvas=document.createElement('canvas');
    canvas.width=w*2;canvas.height=h*2;
    const g=canvas.getContext('2d');g.scale(2,2);draw(g,w,h);
    const tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;textures.push(tex);
    const paint=new T.MeshStandardMaterial({map:tex,roughness:.82});
    materials.set(tex,paint);
    const m=part(parent,geom('panel',()=>new T.PlaneGeometry(1,1)),paint,0,0,z);
    m.scale.set(w,h,1);m.castShadow=false;
  }
  const board=layer(model);
  box(board,trim,0,0,-31,908,639,40);
  box(board,steel,0,0,-10,888,628,14);
  box(board,graphite,0,0,-4,880,620,8);
  map(board,880,620,.12,(g,w,h)=>{
    const fill=g.createLinearGradient(0,0,0,h);
    fill.addColorStop(0,'#576c70');fill.addColorStop(1,'#405557');
    g.fillStyle=fill;g.fillRect(0,0,w,h);
    g.fillStyle='#93a6aa';
    for(let i=20;i<w;i+=20)for(let j=10;j<h;j+=20)g.fillRect(i-.7,j-.7,1.4,1.4);
    for(let i=40;i<=840;i+=10)g.fillRect(i,597,1.1,i%50===40?11:4);
    for(const x of [19,w-19])for(const y of [19,h-19]){
      g.save();g.translate(x,y);g.scale(x<100?1:-1,y<100?1:-1);
      g.fillStyle='#b5d1ca';g.fillRect(0,0,20,2);g.fillRect(0,0,2,20);g.restore();
    }
  });
  for(const x of [-425,425])for(const y of [-225,225]){
    tube(board,trim,x,y,.4,7,1);tube(board,steel,x,y,.9,4,1.6);
    tube(board,graphite,x,y,1.6,1.9,.8);
  }
  function hand(i){
    const id=i?1:-1,accent=i?sea:fire;
    const all=layer(model),base=layer(all,id*486,74,-44);
    box(base,trim,0,0,0,108,124,22);
    tube(base,steel,0,0,16,44,12);tube(base,bone,0,0,56,38,76);
    tube(base,accent,0,0,84,38.5,6);
    tube(base,trim,0,0,99,31,20);
    const shoulder=new V(base.position.x,base.position.y,74);
    ball(all,graphite,...shoulder.toArray(),34);
    function link(r){
      const m=tube(all,bone,0,0,0,r,1);
      const shaft=tube(all,graphite,0,0,0,r*.8,1);
      const seam=tube(all,accent,0,0,0,r+.5,1);
      const band=tube(all,steel,0,0,0,r+.4,1);
      return (a,b)=>{
        const p=u=>a.clone().lerp(b,u);
        strut(shaft,a,b);strut(m,p(.08),p(.86));strut(seam,p(.18),p(.21));strut(band,p(.81),p(.86));
      };
    }
    const first=link(25),second=link(19),elbow=layer(all),end=layer(all);
    ball(elbow,graphite,0,0,0,33);
    tube(elbow,bone,0,0,0,28,58);
    tube(elbow,trim,0,0,29,22,5);tube(elbow,accent,0,0,32,15,3);
    tube(elbow,steel,0,0,34,7,3);
    ball(end,trim,0,0,0,24);
    const wrist=layer(all),tool=layer(wrist);
    tube(tool,steel,0,0,80,17,20);tube(tool,bone,0,0,64,20,18);
    tube(tool,accent,0,0,53,21,5);
    box(tool,graphite,0,0,41,34,108,19);
    box(tool,bone,0,0,45,36,100,10);
    box(tool,graphite,0,0,51,13,96,2);
    const fingers=[-1,1].map(sign=>{
      const m=layer(tool);
      box(m,steel,0,sign*3,19,13,7,37);
      box(m,trim,0,sign*2,1,17,5,13);
      box(m,accent,0,sign*5,8,13,3,7);
      box(m,bone,0,0,31,19,13,9);return m;
    });
    return (pose,grip,s,visible)=>{
      all.visible=visible;
      if(!visible)return;
      const [x,y,z,a,w,b]=pose;
      wrist.position.set(x,y,z);wrist.rotation.z=a;tool.rotation.y=-b;
      const half={pen:8,bud:7,block:17*s.scale,base:s.cube?.[2]/2,top:s.cube?.[2]/2,cup:s.cup?.[2]+2}[grip?.[0]];
      const jaw=half||w;
      fingers[0].position.y=-jaw;fingers[1].position.y=jaw;
      const q=new V(x-100*sin(b)*cos(a),y-100*sin(b)*sin(a),z+100*cos(b));
      end.position.copy(q);
      const d=q.clone().sub(shoulder),len=d.length();d.normalize();
      const pole=new V(id*.4,.8,1);
      pole.addScaledVector(d,-pole.dot(d)).normalize();
      const hinge=shoulder.clone().lerp(q,.47).addScaledVector(pole,Math.min(320,Math.sqrt(Math.max(2500,530**2-len**2/4))));
      elbow.position.copy(hinge);
      elbow.quaternion.setFromUnitVectors(up,d.clone().cross(pole).multiplyScalar(id).normalize());
      first(shoulder,hinge);second(hinge,q);
    };
  }
  const arms=[hand(0),hand(1)];
  const target=layer(model);
  box(target,trim,0,0,.45,196,28,.6);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*49;
    box(target,palette[i],x,0,.9,30,2,.4);
    box(target,steel,x-23,0,.9,1,22,.4);
  }
  const blocks=[];
  function letters(paths){
    if(blocks.length)return;
    paths.forEach((letter,i)=>{
      const m=layer(model);
      box(m,palette[i],0,0,0,34,34,32);
      box(m,bone,0,0,16.3,33.8,33.8,1.3);
      box(m,trim,0,0,-16.5,32,32,.85);
      for(const stroke of letter){
        const pts=stroke.map(([x,y])=>new V(x,y*1.13,17.15));
        for(let k=0;k<pts.length;k++){
          tube(m,trim,...pts[k].toArray(),1.22,.4);
          if(!k)continue;
          const seg=pts[k].clone().sub(pts[k-1]);
          box(m,trim,...pts[k].clone().lerp(pts[k-1],.5).toArray(),seg.length(),2.44,.4).rotation.z=Math.atan2(seg.y,seg.x);
        }
      }
      blocks.push(m);
    });
  }
  const cube=layer(model),cap=layer(cube);
  // Unit cube scaled to the sampled side. The +x edge on its top carries the red patch.
  for(let k=0;k<3;k++)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const face=k===2?cap:cube,x=i/3,y=j/3,z=(k+.5)/3;
    box(face,trim,x,y,z,.332,.332,.332);
    if(k===2)box(face,i===1&&!j?0xf33413:bone,x,y,1,.305,.305,.007);
    if(Math.abs(i))box(face,i===1?sea:fire,i*.501,y,z,.007,.304,.304);
    if(Math.abs(j))box(face,j===1?0x6d9dfb:0xffc04c,x,j*.501,z,.304,.007,.304);
  }
  const cup=layer(model),pen=layer(model);
  const glass=new T.MeshStandardMaterial({color:0x8bdacb,transparent:true,opacity:.35,depthWrite:false,side:T.DoubleSide});
  materials.set('glass',glass);
  const wall=part(cup,geom('cup',()=>new T.CylinderGeometry(1,1,1,48,1,true)),glass,0,0,.5);
  wall.rotation.x=turn;wall.castShadow=false;
  tube(cup,steel,0,0,.025,1.05,.05);
  const lip=ring(model,sea,0,0,0,1,.06);
  tube(pen,bone,0,0,0,7.9,132).rotation.z=turn;
  tube(pen,0xeb3624,53,0,0,8.2,26).rotation.z=turn;
  tube(pen,trim,-60,0,0,7.9,12).rotation.z=turn;
  box(pen,graphite,5,0,7.9,31,3,.5);
  const dock=layer(model),lid=layer(dock),bud=layer(model);
  box(dock,bone,0,0,10,54,40,20);
  box(dock,steel,0,0,18,54.1,40.1,1);
  const hole=tube(dock,trim,0,0,20.1,9,.6);
  box(lid,bone,0,20,0,49,40,5);
  box(lid,sea,0,20,-2.6,40,28,.6);
  ball(bud,bone,0,0,6,7);
  tube(bud,bone,0,0,-5,4.5,18);
  tube(bud,fire,4,0,10,3.2,6);
  tube(bud,trim,-1,0,13,2,.5);
  function follow(m,rest,grips,poses,kind,index){
    const i=grips.findIndex(h=>h?.[0]===kind&&(index==null||h[4]===index));
    if(i<0){
      const [x,y,z,a,b=0]=rest;
      m.position.set(x,y,z);m.rotation.set(0,-b,a,'ZYX');return;
    }
    const [x,y,z,a,,b]=poses[i],[,dx,dy,delta]=grips[i];
    const q=new T.Quaternion().setFromEuler(new T.Euler(0,-b,a,'ZYX'));
    m.position.set(dx,dy,0).applyQuaternion(q).add(new V(x,y,z));
    m.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(up,delta));
  }
  function pose(s,visible){
    const {hold:h,arms:p}=s;
    arms.forEach((draw,i)=>draw(p[i],h[i],s,visible[i]));
    target.visible=!!s.target;
    if(s.target){
      const [x,y,r]=s.target;
      target.position.set(x,y,0);target.rotation.z=r;
    }
    blocks.forEach((m,i)=>{
      m.visible=!!s.blocks;
      if(m.visible){
        const [x,y,a]=s.blocks[i];
        m.scale.setScalar(s.scale);
        follow(m,[x,y,17*s.scale,a],h,p,'block',i);
      }
    });
    cube.visible=!!s.cube;
    if(s.cube){
      const [x,y,w,a,q]=s.cube;
      cube.position.set(x,y,0);cube.scale.setScalar(w);cube.rotation.z=a;cap.rotation.z=q;
    }
    pen.visible=lip.visible=cup.visible=!!s.cup;
    if(s.cup){
      const [x,y,r,z]=s.cup,[u,v,a]=s.marker;
      cup.position.set(x,y,0);cup.scale.set(r+1.8,r+1.8,z);lip.position.set(x,y,z);lip.scale.setScalar(r+1);
      follow(pen,s.tip?[...s.tip,115,0,turn]:[u,v,8,a],h,p,'pen');
    }
    dock.visible=bud.visible=!!s.case;
    if(s.case){
      const [x,y,a,k]=s.case;
      dock.position.set(x,y,0);dock.rotation.z=a;dock.scale.setScalar(k);
      lid.position.set(0,20,21);lid.rotation.x=s.lid===2?PI:s.lid===1?1.74:1.325;
      const [u,v,b]=s.bud,[j,l]=s.socket;
      hole.position.x=((j-x)*cos(a)+(l-y)*sin(a))/k;
      follow(bud,s.seated?[j,l,21,a]:[u,v,14,b],h,p,'bud');
    }
  }
  function free(){
    for(const group of [shapes,materials,textures])for(const item of group.values())item.dispose();
  }
  return {pose,letters,free};
}

function interpolate(a,b,t){
  const s={...b,hold:t<1?a.hold:b.hold};
  const between=(p,q,angle)=>q.map((v,i)=>(i===angle?shortest:mix)(p[i],v,t));
  s.arms=b.arms.map((p,i)=>between(a.arms[i],p,3));
  if(b.blocks)s.blocks=b.blocks.map((p,i)=>between(a.blocks[i],p,2));
  if(b.cube)s.cube=between(a.cube,b.cube,3);
  if(b.bud)s.bud=between(a.bud,b.bud,2);
  if(b.marker)s.marker=between(a.marker,b.marker,2);
  return s;
}

function bounds(s){
  const xs=[],ys=[];
  function add([x,y],r){xs.push(x-r,x+r);ys.push(y-r,y+r)}
  if(s.target){add(s.target,112);s.blocks.forEach(p=>add(p,28))}
  if(s.case){add(s.case,68);add(s.bud,22)}
  if(s.cube)add(s.cube,55);
  if(s.marker){add(s.marker,80);add(s.cup,54)}
  const x=Math.min(...xs),w=Math.max(...xs)-x,y=Math.min(...ys),h=Math.max(...ys)-y;
  return [(x+w/2)*.86,(y+h/2)*.9,Math.max(255,w+100),Math.max(205,h+115)];
}

// Four columns from World.camera(), taken before the policy modifies z in place.
const decoded=new WeakMap();
export function samples(e){
  if(!e?.cloud)return null;
  if(!decoded.has(e)){
    const s=atob(e.cloud),buf=new Uint8Array(s.length);
    for(let i=0;i<s.length;i++)buf[i]=s.charCodeAt(i);
    decoded.set(e,new Float32Array(buf.buffer));
  }
  return decoded.get(e);
}

export function stage(canvas,signal){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),model=new T.Group(),camera=new T.OrthographicCamera(-600,600,400,-400,1,4800);
  camera.up.set(0,0,1);camera.position.set(50,-1150,1730);scene.add(model);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minZoom=.45;orbit.maxZoom=9;orbit.maxPolarAngle=1.49;
  const rig=body(model);
  const sky=new T.HemisphereLight(0xeafaff,0x929696,1.82);sky.position.set(0,0,1);
  const key=new T.DirectionalLight(0xfff3d9,2.28);
  key.position.set(480,-450,1520);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-690,right:690,top:690,bottom:-690,near:260,far:2300});
  key.shadow.mapSize.set(1536,1536);key.shadow.bias=-.0003;key.shadow.normalBias=.8;
  const fill=new T.DirectionalLight(0xd1f5ff,1.2);fill.position.set(-550,370,400);
  scene.add(sky,key,fill);
  const geometry=new T.BufferGeometry(),mat=new T.PointsMaterial({vertexColors:true,size:1.8,sizeAttenuation:false});
  const cloud=new T.Points(geometry,mat);scene.add(cloud);cloud.frustumCulled=false;
  let lastRead,lastSel,oldFrame,bbox,frameToken=0,w=0,h=0,mode='scene',eye=false;
  function render(){if(!signal.aborted&&w&&h)renderer.render(scene,camera)}
  function showPoints(e,selection){
    cloud.visible=!!e;
    if(!e||e===lastRead&&selection===lastSel)return;
    lastRead=e;lastSel=selection;
    const p=samples(e),n=p.length/4;
    const pts=new Float32Array(3*n),colors=new Float32Array(3*n),set=selection&&new Set(selection);
    const color=new T.Color();
    let low=Infinity;
    for(let i=2;i<p.length;i+=4)low=Math.min(low,p[i]);
    for(let i=0;i<n;i++){
      const [x,y,z,r]=p.subarray(4*i,4*i+4);
      pts.set([x,y,z],3*i);
      color.set(r<63?0x869993:r>186?fire:z-low<3?0x596f73:z-low>70?0xffdb78:z-low>34?0xa7f5df:0xe2f2ff);
      if(set)color.set(set.has(i)?0xffbb58:0x647882);
      color.toArray(colors,3*i);
    }
    // Release old WebGL buffers before replacing differently sized sensor reads.
    geometry.dispose();
    geometry.setAttribute('position',new T.BufferAttribute(pts,3));
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  function fit(reset=false){
    if(!bbox||w<1||h<1)return;
    const close=mode==='focus',points=mode==='points';
    const [x,y,bw,bh]=close?bbox:[0,0,points?930:1130,points?710:735];
    const scale=Math.max(bw/w,bh/h);
    camera.left=-scale*w/2;camera.right=-camera.left;
    camera.top=scale*h/2;camera.bottom=-camera.top;
    mat.size=scale>1.8?1.9:2.6;
    if(reset){
      const z=points?0:close?36:14;
      orbit.target.set(x,y,z);camera.position.set(x+(points?0:close?420:120),y-(points?5:close?1270:1100),z+(points?2100:close?1450:1890));
      camera.zoom=1;eye=false;
    }
    camera.updateProjectionMatrix();orbit.update();render();
  }
  function resize(){
    const a=canvas.clientWidth,b=canvas.clientHeight;
    if(a&&b&&(a!==w||b!==h)){w=a;h=b;renderer.setSize(w,h,false);fit()}
  }
  orbit.addEventListener('change',render);orbit.addEventListener('start',()=>{eye=true});
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
  function place(frame,ms=0){
    const {s,arms,reading,selection}=frame;
    const prev=oldFrame,first=!prev||prev.start!==frame.start;
    if(first)bbox=bounds(s);
    oldFrame=frame;
    cancelAnimationFrame(frameToken);
    model.visible=mode!=='points';cloud.visible=!model.visible&&!!reading;
    if(!model.visible)showPoints(reading,selection);
    if(first)fit(!eye||mode==='focus');
    const animate=model.visible&&!first&&ms>32&&prev.s!==s;
    const begin=performance.now();
    function draw(now){
      const t=animate?Math.min(1,Math.max(0,(now-begin)/ms)):1;
      rig.pose(t<1?interpolate(prev.s,s,t*t*(3-2*t)):s,arms);
      render();
      if(t<1)frameToken=requestAnimationFrame(draw);
    }
    draw(begin);
  }
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frameToken);ro.disconnect();orbit.dispose();rig.free();
    mat.dispose();geometry.dispose();renderer.dispose();
  },{once:true});
  return {
    prepare:paths=>rig.letters(paths),
    place,
    stop:()=>{if(oldFrame)place(oldFrame)},
    mode(next){mode=next;if(oldFrame){place(oldFrame);fit(true)}},
    reset(){fit(true)}
  };
}
