// Original illustrative hand. Coordinates in mm in a wrist frame with
// +y distal, +z palmar and +x toward the right thumb. Mirror x on the left.
// Only the ordering and meaning of the 20 angles come from emg2pose.
// No recorded coordinates, anatomical mesh or UmeTrack code are embedded.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

const link=(parent,o,x=0,y=0,z=0)=>{
  parent.add(o);o.position.set(x,y,z);return o;
};
const group=(parent,...xyz)=>link(parent,new T.Group(),...xyz);
const surf=(parent,geo,mat,...xyz)=>link(parent,new T.Mesh(geo,mat),...xyz);
const ceramic=(color,roughness=.6)=>new T.MeshStandardMaterial({color,metalness:.07,roughness});
const flat=(color,opacity=1)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide});

// A section gives longitudinal position, width and depth radii, then offset.
// Every cross-section has its own profile, including the thumb's slanted pad.
function shell(sections,N=32,palm=false){
  const pos=[],indices=[];
  for(const [y,w,d,x=0,z=0] of sections){
    const a=pos.length/3;
    for(let i=0;i<N;i++){
      const t=i*Math.PI*2/N;
      const lateral=x+w*Math.cos(t),depth=Math.sin(t);
      let relief=0;
      if(palm&&depth>0){
        const pad=(cx,cy,sx,sy)=>Math.exp(-(((lateral-cx)/sx)**2+((y-cy)/sy)**2));
        relief=depth*(9*pad(20,39,15,24)+5*pad(-18,42,14,32)-2.7*pad(0,55,14,19));
      }
      pos.push(lateral,y,z+d*depth+relief);
      if(a){
        const m=a+i,n=a+(i+1)%N;
        indices.push(m-N,m,n-N,m,n,n-N);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

function segment(length,r,tip){
  const end=tip?length-r*.92:length;
  const shape=[[-r*.92,.03,.03],[-r*.73,r*.62,r*.62],[-r*.34,r*.94,r*.91],
    [0,r,r],[r*.34,.97*r,.96*r],[end*.50,.91*r,.95*r,0,.035*r],
    [end*.8,.91*r,.94*r,0,.04*r],[end,.91*r,.90*r,0,.026*r],
    [end+r*.38,r*.83,r*.81],[end+r*.71,r*.58,r*.55],[end+r*.86,r*.30,r*.30],
    [end+r*.92,.02,.02]];
  return shell(shape,24);
}

// The first two degrees of freedom per digit share a base joint. Other
// rotations propagate through the phalanges, including the thumb's opposed
// MCP and IP axes. Pose values are applied without a display clamp.
export function skeleton(){
  const root=new T.Group(),joints=[],tips=[];
  const bases=[
    [19,26,10, .86, -1.16, [44,32,24],11.2],
    [23,88,0, .048,-.066,[40,25,21],9.8],
    [3,92,-1, -.035,.024,[44,28,22],10.0],
    [-16,87,0,-.117,.19,[40,26,21],9.4],
    [-33,78,4,-.225,.30,[32,21,18],8.05]
  ];
  bases.forEach(([x,y,z,angle,roll,lengths,r],finger)=>{
    const base=group(root,x,y,z);
    base.rotation.z=-angle;
    if(!finger)base.rotateX(.56);
    const outer=group(base),inner=group(outer);
    const start=group(inner);
    start.rotation.y=roll;
    const mid=group(start,0,lengths[0],0),last=group(mid,0,lengths[1],0);
    joints.push(outer,inner,mid,last);
    tips.push(group(last,0,lengths[2],0));
  });
  const thumbAxis=new T.Vector3(.62,.28,.73).normalize();
  const spread=new T.Vector3(-.94,.12,.31).normalize();
  function apply(q,side){
    root.scale.x=side==='left'?-1:1;
    joints[0].quaternion.setFromAxisAngle(thumbAxis,q[0]);
    joints[1].quaternion.setFromAxisAngle(spread,q[1]);
    for(let j=2;j<20;j++){
      if(j%4===0)joints[j].rotation.z=-q[j];
      else joints[j].rotation.x=q[j];
    }
    root.updateMatrixWorld(true);
  }
  return {root,joints,tips,bases,apply};
}

function skin(hand){
  const {root,bases,joints}=hand;
  const body=ceramic(0xf0d8bb),nail=ceramic(0xfff2df,.32),band=ceramic(0x263635),
    strap=ceramic(0x465256,.48),joint=ceramic(0xb99271);
  const sphere=new T.SphereGeometry(1,24,16);
  function oval(parent,material,xyz,dims,twist=0){
    const a=surf(parent,sphere,material,...xyz);
    a.scale.set(...dims);a.rotation.z=twist;return a;
  }
  surf(root,shell([[-41,.1,.1],[-40,28,16],[-37,30,18],[-25,30,17],[-6,27,15],
    [5,27,15],[20,30,16],[30,34,16.5,0,1],[40,36,17,0,1],[48,38,16.5,0,1],[55,39,16,0,1],[64,40,15,-1,0],[70,40,14,-2,0],
    [79,38,12,-2],[87,30,10,1,-1],[92,23,9,4,-1],[96,15,6,4,-1],[98,.1,.1,4,-1]],56,true),body);
  for(let i=0;i<5;i++){
    const [,,,,,lengths,width]=bases[i];
    const mounts=[joints[i*4+1].children[0],joints[i*4+2],joints[i*4+3]];
    mounts.forEach((frame,n)=>{
      const r=width*[1,.89,.80][n],L=lengths[n];
      surf(frame,segment(L,r,n===2),body);
      if(n===2)oval(frame,nail,[0,L*.55,-r*.84],[r*.63,L*.27,r*.14]);
      if(n){
        // One narrow flexion crease across the palmar face of each hinge.
        const crease=new T.TorusGeometry(r*.965,.38,5,15,1.86);
        const arc=surf(frame,crease,joint,0,r*.15);
        arc.rotation.x=Math.PI/2;arc.rotateZ(.64);
      }
    });
  }
  surf(root,shell([[-34,29,17],[-32,32,20],[-29,32.5,20.5],[-8,31,19.5],
    [-5,30,18.5],[-4,26,15]]),band);
  for(const y of [-31,-7])surf(root,shell([[y-.55,32,20],[y,32.2,20.2],[y+.55,32,20]]),strap);
  const lights=[];
  for(let i=0;i<16;i++){
    const t=(i-3)*Math.PI/8;
    const holder=group(root,32*Math.cos(t),-19,20.5*Math.sin(t));
    holder.rotation.y=Math.atan2(Math.cos(t)/32,Math.sin(t)/20.5);
    const size=Math.hypot(32*Math.sin(t),20*Math.cos(t))*.32;
    surf(holder,new T.BoxGeometry(size,18,2),strap);
    const led=new T.MeshBasicMaterial({color:0x41665a});
    lights.push(led);
    surf(holder,new T.BoxGeometry(size*.74,3,1),led,0,4,1.15);
  }
  return lights;
}

const grey=new T.Color(0x4a5b59),mint=new T.Color(0x67f6ca);
export function handView(canvas,choose){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-160,160,115,-115,1,1200);
  const hand=skeleton(),truth=skeleton(),lights=skin(hand);
  scene.add(hand.root);
  const aim=new T.Vector3(12,72,20);
  camera.up.set(-.24,1,0).normalize();
  camera.position.copy(aim).add(new T.Vector3(-145,64,350));
  camera.lookAt(aim);
  const orbit=new OrbitControls(camera,canvas);
  orbit.target.copy(aim);orbit.enableZoom=false;orbit.enablePan=false;
  orbit.rotateSpeed=.7;orbit.update();orbit.saveState();
  scene.add(new T.HemisphereLight(0xfffbf3,0xb5c4ce,1.3));
  const sun=(color,power,x,y,z)=>link(scene,new T.DirectionalLight(color,power),x,y,z);
  sun(0xffead1,1.98,5,6,4);sun(0xafe4f5,2.32,-1,2,-2);sun(0x8794af,.43,-3,0,3);
  const ring=surf(scene,new T.RingGeometry(10.5,12.1,40),flat(0xff733e));
  const core=surf(scene,new T.CircleGeometry(2.3,20),flat(0xd04712));
  const dim=surf(scene,new T.RingGeometry(12.4,13,40),flat(0xffffff,.8));
  const point=new T.SphereGeometry(1.85,12,7),light=flat(0x64edc7);
  const dots=Array.from({length:20},()=>surf(scene,point,light));
  const pos=new T.BufferAttribute(new Float32Array(5*3*6),3);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',pos);
  const refs=link(scene,new T.LineSegments(geo,new T.LineBasicMaterial({
    color:0x41d0ae,transparent:true,depthTest:false,depthWrite:false,opacity:.96})));
  refs.frustumCulled=false;
  const marks=hand.joints.map(()=>new T.Vector3());
  function render(){
    for(const a of [ring,core,dim])a.quaternion.copy(camera.quaternion);
    renderer.render(scene,camera);
  }
  function fit(){
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.setSize(w,h,false);
    const radius=Math.max(122,96*h/w);
    camera.top=radius;camera.bottom=-radius;camera.left=-radius*w/h;camera.right=-camera.left;
    camera.updateProjectionMatrix();render();
  }
  let press,picked=5;
  canvas.onpointerdown=e=>press=[e.clientX,e.clientY];
  canvas.onclick=e=>{
    if(!press||Math.hypot(e.clientX-press[0],e.clientY-press[1])>5)return;
    const b=canvas.getBoundingClientRect();
    let best=26,j=-1;
    marks.forEach((p,i)=>{
      if(i%4===0)return;
      const s=p.clone().project(camera);
      const d=Math.hypot(e.clientX-b.left-(s.x+1)*b.width/2,e.clientY-b.top-(1-s.y)*b.height/2);
      if(d<best){best=d;j=i}
    });
    if(j>=0)choose(j%4===1&&j===picked?j-1:j);
  };
  canvas.ondblclick=()=>orbit.reset();
  const observer=new ResizeObserver(fit);
  observer.observe(canvas);orbit.addEventListener('change',render);fit();
  let lastPose,lastPick,lastTarget,lastSide,lastChannels='';
  return {
    home:()=>orbit.reset(),
    draw({pose,h},side,j,ref){
      const channels=Array.from({length:16},(_,i)=>Math.round(50*(h[i]||0))).join(',');
      if(pose===lastPose&&j===lastPick&&ref===lastTarget&&side===lastSide&&lastChannels===channels)return;
      lastPose=pose;lastPick=picked=j;lastTarget=ref;lastSide=side;lastChannels=channels;
      hand.apply(pose,side);
      hand.joints.forEach((obj,i)=>marks[i].setFromMatrixPosition(obj.matrixWorld));
      for(const o of [ring,core,dim])o.position.copy(marks[j]);
      lights.forEach((l,i)=>l.color.lerpColors(grey,mint,Math.min(1,(h[i]||0)*.28)));
      refs.visible=!!ref;
      for(const q of dots)q.visible=!!ref;
      if(ref){
        truth.apply(ref,side);
        let k=0;
        for(let f=0;f<5;f++){
          const chain=[truth.joints[f*4+1],truth.joints[f*4+2],truth.joints[f*4+3],truth.tips[f]];
          for(let d=0;d<4;d++){
            const v=dots[f*4+d].position.setFromMatrixPosition(chain[d].matrixWorld);
            if(d>0)pos.setXYZ(k++,v.x,v.y,v.z);
            if(d<3)pos.setXYZ(k++,v.x,v.y,v.z);
          }
        }
        pos.needsUpdate=true;
      }
      canvas.dataset.joint=j;
      canvas.dataset.pose=pose.join(',');
      canvas.dataset.reference=ref?'visible':'hidden';
      render();
    },
    destroy(){
      observer.disconnect();orbit.dispose();
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
      renderer.dispose();
    },
  };
}
