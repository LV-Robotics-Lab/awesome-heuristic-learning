import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {fingerprint,instance,unzip} from './codec.mjs';

const tau=Math.PI*2,half=Math.PI/2,up=new T.Vector3(0,0,1);
const xyz=(...p)=>new T.Vector3(...p);
const paint=(color,params={})=>new T.MeshStandardMaterial({color,...params});
const item=(parent,g,m,p)=>{
  const o=new T.Mesh(g,m);
  if(p)o.position.fromArray(p);
  parent.add(o);return o;
};
function release(root){
  const set=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.isInstancedMesh)set.add(o);
    set.add(o.geometry);
    for(const m of [].concat(o.material)){set.add(m); if(m.map)set.add(m.map)}
  });
  for(const obj of set)obj.dispose();
}
export async function loadRider(signal){
  const [data,raw]=await Promise.all(['rider.json','rider.bin'].map(async(path,i)=>{
    const r=await fetch(new URL(path,import.meta.url),{signal});
    if(!r.ok)throw Error('G1 · '+path);
    return i?unzip(new Uint8Array(await r.arrayBuffer())):r.json();
  }));
  if(await fingerprint(raw)!==data.sha256)throw Error('G1 · mesh digest');
  return {data,raw};
}
function makeRider(root,{data,raw}){
  const bodies=Array.from({length:39},()=>{const b=new T.Group();root.add(b);return b});
  const trim=paint(0x20262c,{metalness:.42,roughness:.4}),al=paint(0xd4dde3,{metalness:.3,roughness:.4});
  const orange=paint(0xf25420,{metalness:.2,roughness:.34}),frame=paint(0x009083,{metalness:.22,roughness:.32});
  const chrome=paint(0x98aabb,{metalness:.5,roughness:.32}),tire=paint(0x171b1f,{roughness:.82});
  for(const [id,name,t,p,offset,v,f] of data.parts){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(raw.buffer,offset,v*3),3));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(raw.buffer,offset+v*12,3*f),1));
    geo.computeVertexNormals();
    item(bodies[id],geo,t==='black'?trim:al,p).name=name;
  }
  for(const [id,name,shape,[r,h,z],p,[w,a,b,c]] of data.bike){
    let el;
    if(shape===5){
      // The physical contact is the author's flat 70 mm cylinder. Keep the rim,
      // valve, hub and spokes inside its radius. Both wheels use body rotation.
      const wheel=new T.Group();bodies[id].add(wheel);el=wheel;
      item(wheel,new T.TorusGeometry(r-h+.004,h-.004,12,56),tire);
      item(wheel,new T.TorusGeometry(r-h*2+.01,.014,8,56),chrome);
      item(wheel,new T.TorusGeometry(r-h+.003,.0025,5,52),orange,[0,0,.031]);
      item(wheel,new T.CylinderGeometry(.027,.027,.095,16).rotateX(half),trim);
      const wire=new T.CylinderGeometry(.0024,.0024,.349,4);
      for(let j=0;j<9;j++)item(wheel,wire,chrome).rotation.z=Math.PI*j/9;
      item(wheel,new T.BoxGeometry(.012,.05,.016),orange,[0,.127,0]);
    }else if(shape===3){
      el=item(bodies[id],new T.CapsuleGeometry(r,2*h,3,12).rotateX(half),id===31?frame:id===33?orange:trim);
    }else if(shape===6){
      el=item(bodies[id],new T.BoxGeometry(r*2,h*2,z*2),name.includes('tread')?orange:trim);
    }
    if(el){el.position.fromArray(p);el.quaternion.set(a,b,c,w);el.name=name}
  }
  bodies.forEach(b=>b.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}}));
  return bodies;
}

function track(input,grade){
  const root=new T.Group(), staticParts=new Map(),dynamic=[];
  const box=new T.BoxGeometry(1,1,1);
  const post=new T.CylinderGeometry(1,1,1,10).rotateX(half);
  const pine=new T.ConeGeometry(1,1,7).rotateX(half);
  const stone=new T.DodecahedronGeometry(1);
  const dummy=new T.Object3D();
  const start=input[16], end=input[17],rise=input[18],summit=input[1]+162;
  const stop=input[52202]+16;
  function place(s,y=0){
    const key=Math.min(s/.05,10399.99),k=Math.max(0,Math.floor(key)),f=key-k,i=195+k*5;
    const val=j=>(1-f)*input[i+j]+f*input[i+j+5];
    const a=val(2),b=val(3),z=grade*Math.max(0,18-Math.abs(s-summit));
    return {x:val(0)-y*b,y:val(1)+y*a,z,yaw:Math.atan2(b,a)};
  }
  let seed=394056;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  function stamp(g,color,p,w,d,h,lift=0,side=0,pitch=0){
    const stamps=staticParts.get(g)??[];
    if(!stamps.length)staticParts.set(g,stamps);
    dummy.position.set(p.x,p.y,p.z+lift);
    dummy.rotation.set(0,pitch,p.yaw+side,'ZYX');
    dummy.scale.set(w,d,h);
    dummy.updateMatrix();
    stamps.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  function band(begin,last,lo,hi,z,color,grass=false){
    const vs=[],ix=[],uv=[];
    const sections=new Set([begin,last]);
    for(let s=begin+.42;s<last;s+=.42)sections.add(s);
    for(const s of [summit-18,summit,summit+18])if(begin<s&&s<last)sections.add(s);
    for(const s of [...sections].sort((a,b)=>a-b)){
      const index=vs.length/3;
      for(const y of [lo,hi]){
        const p=place(s,y);
        vs.push(p.x,p.y,p.z+z);uv.push(s*.45,y*.45);
      }
      if(index)ix.push(index-2,index,index-1,index-1,index,index+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vs,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
    g.computeVertexNormals();
    const mesh=item(root,g,paint(color,grass?{map:grain}:{}));mesh.receiveShadow=true;
  }
  const pixels=new Uint8Array(128*128*4);
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=pixels[i+1]=pixels[i+2]=185+random()*70;pixels[i+3]=255;
  }
  const grain=new T.DataTexture(pixels,128,128);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.generateMipmaps=true;
  grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter;grain.needsUpdate=true;
  band(-6,stop,-2.48,2.48,0,0x58666c,true);
  band(start,end,-2.36,2.36,rise,0xa59780,true);
  for(let u=start+.45;u<end;u+=.68)stamp(box,0x665842,place(u),.021,4.66,.002,rise+.001);
  for(const [s,k] of [[start,-1],[end,1]]){
    stamp(box,0xffb02e,place(s-k*.028),.057,4.71,.005,rise+.0025);
    stamp(box,0xb8432a,place(s),.009,4.72,rise,rise/2);
  }
  for(let i=-4;i<stop;i+=2.6){
    if(i>start-.7&&i<end+.7)continue;
    const p=place(i),pitch=summit-i;
    stamp(box,0xffd16a,p,.92,.047,.003,.005,0,Math.abs(pitch)<18?-Math.sign(pitch)*Math.atan(grade):0);
  }
  for(const side of [-1,1]){
    const edge=(a,b)=>side>0?[a,b]:[-b,-a];
    band(-6,stop,...edge(2.32,2.406),.005,0xfdf8e4);
    band(-6,stop,...edge(2.43,2.85),-.002,0xccad82,true);
    band(-6,stop,...edge(2.8,4.4),-.011,0x97ab68,true);
    band(summit-18,summit+18,...edge(2.45,2.7),.08,0xf3e5cc);
    for(let s=3;s<stop;s+=6){
      const p=place(s,side*2.7);
      stamp(post,0xf0f4ee,p,.036,.036,.54,.23);stamp(post,0xf87d36,p,.039,.039,.09,.437);
    }
    for(let i=0;i<12;i++)stamp(box,0x40dab4,place(input[50]+i*(input[51]-input[50])/11,side*2.18),.28,.13,.009,.005);
    const rail=place((input[54]+input[55])/2,side*(input[56]+.04));
    stamp(box,0xce5436,rail,input[55]-input[54],.08,.3,.16);
    stamp(box,0xf5f8f2,rail,input[55]-input[54],.08,.014,.316);
    for(const s of input.slice(4,16)){
      const g=place(s,1.3*side);
      stamp(post,0xffaf26,g,.047,.047,1.44,.72);
      for(const k of [.16,1.14])stamp(post,0x2f3438,g,.048,.048,.12,k);
      stamp(box,0xffb025,place(s,side*1.44),.04,.3,.16,1.36);
    }
  }
  band(input[52201],input[52202],-1.9,1.9,.01,0x237e71);
  for(let i=0;i<2;i++)for(let j=0;j<16;j++)
    stamp(box,(i+j)%2?0xf5f5e7:0x282a2b,place(input[52201]+i*.285,(j-7.5)*.285),.285,.285,.005,.016);
  const meadow=item(root,new T.PlaneGeometry(1700,1700),paint(0x89a76e,{map:grain}));
  const uv=meadow.geometry.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*410,uv.getY(i)*410);
  meadow.position.z=-.045;meadow.receiveShadow=true;
  const points=Array.from({length:Math.ceil(stop/2)+5},(_,i)=>place(i*2-6));
  for(let i=0;i<1930;i++){
    const p=place(random()*(stop+32)-16,(random()<.5?-1:1)*(4.9+random()*48));
    if(points.some(q=>(p.x-q.x)**2+(p.y-q.y)**2<22))continue;
    p.z=-.053;
    if(random()<.21){
      const r=random()*.61+.06;
      stamp(stone,random()<.47?0x7c8176:0xafad8e,p,r,r*.7,r*.81);
    }else{
      const h=1.9+random()*5.7,r=(i%4===0?.22:.17)*h;
      const c=[0x42735c,0x597b52,0x345f54,0x6c8d53][Math.floor(random()*4)];
      stamp(post,0x75593e,p,.015*h,.015*h,.50*h,.21*h);
      if(i%4===0){
        stamp(stone,c,p,r,.84*r,.28*h,.64*h,i);
        stamp(stone,0x779450,p,.82*r,.86*r,.22*h,.81*h,i+.3);
      }else{
        stamp(pine,0x3d6850,p,r,r,.39*h,.375*h,i);
        stamp(pine,c,p,.89*r,.89*r,.40*h,.535*h,i+.6);
        stamp(pine,c,p,.67*r,.67*r,.405*h,.68*h,i+.9);
        stamp(pine,0x518162,p,.44*r,.44*r,.36*h,.82*h,i+.28);
      }
    }
  }
  for(let j=0;j<65;j++){
    const yaw=j/65*tau,dist=186+random()*50;
    const h=26+random()*67,p={x:25+Math.cos(yaw)*dist,y:86+Math.sin(yaw)*dist,z:0,yaw};
    stamp(pine,0x779391,p,57,52,h,h/2,j);
    if(h>52)stamp(pine,0xf3f5f2,p,16,14,.28*h,.865*h,j);
  }
  for(const [g,stamps] of staticParts){
    const crowd=new T.InstancedMesh(g,new T.MeshLambertMaterial(),stamps.length);
    stamps.forEach(([m,c],i)=>{crowd.setMatrixAt(i,m);crowd.setColorAt(i,c)});
    crowd.receiveShadow=g===box;root.add(crowd);
  }
  const on=paint(0xffff6d,{emissive:0xffc935,emissiveIntensity:1.6}),off=paint(0x28312f);
  const fixed=paint(0xe65833),strip=paint(0xfff7ed),moving=paint(0x067974);
  const dark=paint(0x26363a),amber=paint(0xffb01e);
  const lamp=new T.SphereGeometry(.098,12,8);
  for(let j=0;j<5;j++){
    const [s,base,amp,hz,angle]=input.subarray(19+j*5,24+j*5),p=place(s);
    const group=new T.Group();group.rotation.z=p.yaw;root.add(group);
    const pads=[];
    const add=(m,v,w,d,h,c)=>{
      const o=item(group,box,m,v);
      o.scale.set(w,d,h);o.castShadow=c;return o;
    };
    for(const side of [-1,1]){
      const opening=input[58];
      add(amp?moving:fixed,[0,(opening+1.42)*side,.58],2*input[59],2.84,1.16,true);
      add(strip,[0,(opening+1.42)*side,.84],.286,2.84,.13);
      add(dark,[0,(opening+.042)*side,.58],.29,.084,1.16);
      add(amber,[0,(opening+.042)*side,1.04],.29,.086,.24);
      for(let i=0;i<4;i++)add(strip,[0,(opening+.3+.55*i)*side,.36],.289,.11,.49).rotation.x=.58*side;
      if(j%2)continue;
      const dist=side*(opening+.17),nr=input[63+j/2];
      add(dark,[0,dist,1.27],.14,.30,.22);
      const bulb=item(group,lamp,off,[-.067,dist,1.27]);
      const pad=add(off,[0,side*Math.abs(nr),.009],.8,.47,.006);
      pads.push({bulb,pad,side,sign:Math.sign(nr)});
    }
    dynamic.push((at,time)=>{
      const y=base+amp*Math.sin(angle+time*tau*hz);
      group.position.set(p.x-y*Math.sin(p.yaw),p.y+y*Math.cos(p.yaw),0);
      for(const {bulb,pad,side,sign} of pads){
        const lit=s-at>=0&&s-at<=input[66]&&sign===side;
        bulb.material=lit?on:off;pad.material=lit?on:off;
      }
    });
  }
  return {root,place,update(at,time){for(const fn of dynamic)fn(at,time)}};
}

export function stage(host,rider,signal){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.9));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  host.prepend(canvas);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(39,1,.025,400);
  cam.up.copy(up);
  const sky=0xd0e4ec;
  scene.background=new T.Color(sky);scene.fog=new T.FogExp2(sky,.013);
  const light=new T.DirectionalLight(0xfff3da,2.0);
  light.castShadow=true;light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-3.6,right:3.6,bottom:-3.6,top:3.6,near:1,far:30});
  light.shadow.normalBias=.008;light.shadow.bias=-.00018;
  const hemisphere=new T.HemisphereLight(0xf5faff,0xd4d9d6,1.73);
  hemisphere.position.set(0,0,10);
  scene.add(light,light.target,hemisphere);
  const line=makeRider(scene,rider);
  const controls=new OrbitControls(cam,canvas);
  controls.enablePan=false;controls.minDistance=.52;controls.maxDistance=12;
  controls.maxPolarAngle=1.53;controls.minPolarAngle=.05;
  const look=xyz(0,0,0),temp=xyz(0,0,0),ahead=xyz(0,0,0);
  let e,pose,positions,rotations,course,mode='follow',view,dirty=false,running=false,raf=0;
  function paint(){raf=0;if(course&&!signal.aborted)renderer.render(scene,cam)}
  function draw(){if(!running&&!raf)raf=requestAnimationFrame(paint)}
  controls.addEventListener('change',draw);
  const ro=new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=host;
    if(w&&h){cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);draw()}
  });
  ro.observe(host);
  signal.addEventListener('abort',()=>{
    ro.disconnect();cancelAnimationFrame(raf);controls.dispose();
    release(scene);renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  function open({world,module},input,grade){
    if(course){scene.remove(course.root);release(course.root);course=null}
    e=instance(module,world);
    if(!e.rig(world.length))throw Error('G1 · model');
    const f=(ptr,len)=>new Float64Array(e.memory.buffer,ptr,len);
    pose=f(e.pose(),50);positions=f(e.positions(),39*3);rotations=f(e.rotations(),39*4);
    course=track(input,grade);scene.add(course.root);
    view=null;dirty=true;
  }
  function frame(record,half,tick){
    if(!course)return;
    running=true;
    pose.set(record.subarray(half?213:0,half?263:50));e.render();
    line.forEach((body,n)=>{
      body.position.fromArray(positions,n*3);
      const i=n*4;
      body.quaternion.set(rotations[i+1],rotations[i+2],rotations[i+3],rotations[i]);
    });
    const along=record[84];
    const {yaw}=course.place(along);
    course.update(along,tick/1000);
    const bike=line[31].position;
    look.copy(bike);look.z+=.48;
    ahead.set(Math.cos(yaw),Math.sin(yaw),0);
    look.addScaledVector(ahead,mode==='chase'?.9:mode==='top'?1:.28);
    if(dirty||view==null){
      const offset={follow:[-1.86,-2.44,.87],chase:[-4.3,-.01,1.5],side:[-.06,-3.04,.39],top:[-1.03,0,7.6]}[mode];
      temp.fromArray(offset).applyAxisAngle(up,yaw);dirty=false;
    }else temp.copy(cam.position).sub(controls.target).applyAxisAngle(up,yaw-view);
    cam.position.copy(temp).add(look);controls.target.copy(look);controls.update();
    view=yaw;
    light.position.set(bike.x+4,bike.y-3,bike.z+7);light.target.position.copy(bike);
    running=false;draw();
  }
  return {open,frame,camera(name){mode=name;dirty=true}};
}
