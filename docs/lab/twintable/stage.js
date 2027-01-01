import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {describe} from './settings.js';

const v3=(...p)=>new T.Vector3(...p);
const txt=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const fixed=(v,n=1)=>Number(v).toFixed(n);
const time=x=>fixed(x/100,2)+' s';
const mm=x=>fixed(x*1000);
const palette=['#3175f6','#15bd6a','#f14937','#f8b723','#e45ece','#10cbd5','#fb803d'];
function create(tag,cls){
  const e=document.createElement(tag);
  e.className=cls;if(tag==='button')e.type='button';return e;
}

// Meter-scale display. Only the compiled geometry is solid. Brackets, traces,
// rulers, light and shadow never enter the separate overhead sensor.
function geometry(meta,i){
  const [x,y,z]=meta.size.slice(i*3,i*3+3);
  if(meta.kind[i]===6)return new T.BoxGeometry(2*x,2*y,2*z);
  if(meta.kind[i]===5)return new T.CylinderGeometry(x,x,2*y,40).rotateX(Math.PI/2);
  if(meta.kind[i]===4)return new T.SphereGeometry(1,36,24).scale(x,y,z);
  throw Error('Unsupported shape '+meta.kind[i]);
}

function table(){
  const texture=create('canvas','');
  texture.width=texture.height=512;
  const g=texture.getContext('2d');
  g.fillStyle='#828e93';g.fillRect(0,0,512,512);
  for(let i=0;i<5;i++){
    const s=i===0?3:1;
    g.fillStyle=i===0?'#909a9f':'#88949a';
    g.fillRect(i*102.4,0,s,512);g.fillRect(0,i*102.4,512,s);
  }
  const map=new T.CanvasTexture(texture);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(8.16,6);map.offset.set(-.08,0);map.anisotropy=8;
  return map;
}

function move(mesh,pos,rot,i,matrix){
  mesh.position.fromArray(pos,3*i);
  const j=9*i;
  matrix.set(rot[j],rot[j+1],rot[j+2],0,rot[j+3],rot[j+4],rot[j+5],0,
    rot[j+6],rot[j+7],rot[j+8],0,0,0,0,1);
  mesh.quaternion.setFromRotationMatrix(matrix);
}

function trail(color){
  const g=new T.BufferGeometry();
  const a=new T.BufferAttribute(new Float32Array(3632*3),3);
  a.setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',a);g.setDrawRange(0,0);
  const line=new T.Line(g,new T.LineBasicMaterial({color,transparent:true,opacity:.82}));
  line.frustumCulled=false;
  return {line,set(positions){
    a.array.set(positions);
    a.needsUpdate=true;g.setDrawRange(0,positions.length/3);
  }};
}

function guide(color){
  const rails=new T.Group();
  const mat=new T.MeshStandardMaterial({color,transparent:true,opacity:.53,roughness:.6});
  function post(parent,x,y,z,w,h,d){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z);parent.add(m);return m;
  }
  const beam=post(rails,0,0,.029,.009,1,.006);
  const shafts=[-1,1].map(()=>post(rails,0,0,.016,.006,.004,.021));
  const flag=post(rails,0,0,.034,.012,.020,.004);
  flag.material=new T.MeshBasicMaterial({color});
  return {rails,set(left,right){
    shafts[0].position.y=-left;shafts[1].position.y=right;
    beam.position.y=(right-left)/2;beam.scale.y=left+right+.004;
  }};
}

function cameraPanel(view,t){
  const panel=create('div','tt-camera'),canvas=create('canvas',''),ctx=canvas.getContext('2d');
  const labels=create('div','tt-colors'),read=create('span','tt-photocount');
  const fit=create('span','tt-fit'),overlay=create('canvas','tt-fit-image'),draw=overlay.getContext('2d');
  const holder=create('div','tt-sensor');
  canvas.width=overlay.width=640;canvas.height=overlay.height=480;
  holder.append(canvas,overlay);panel.append(holder,labels,read,fit);view.append(panel);
  const names=t(['Blue','Green','Red','Yellow','Magenta','Cyan','Orange'],
    ['蓝色','绿色','红色','黄色','品红','青色','橙色']);
  let choice=-1,observed=null,pixels=null,bits=null,prior=null,selected=-2;
  const swatches=palette.map((c,i)=>{
    const el=create('button','tt-mask');el.style.setProperty('--c',c);labels.append(el);
    el.onclick=()=>{choice=i===choice?-1:i;paint()};
    return el;
  });
  function paint(){
    const s=observed;
    if(!s)return;
    const which=bits?choice:-1;
    if(s.image&&s.image!==pixels)pixels=s.image;
    if(prior!==pixels||selected!==which){
      selected=which;prior=pixels;
      if(pixels){
        const data=ctx.createImageData(640,480),mask=1<<which;
        for(let i=0,j=0,k=0;i<pixels.length;i+=3,j+=4,k++){
          if(which===-1||bits[k]&mask){
            data.data[j]=pixels[i];data.data[j+1]=pixels[i+1];data.data[j+2]=pixels[i+2];
          }else{
            data.data[j]=20;data.data[j+1]=31;data.data[j+2]=39;
          }
          data.data[j+3]=255;
        }
        ctx.putImageData(data,0,0);
      }else ctx.clearRect(0,0,640,480);
    }
    txt(read,s.read?'RGB #'+s.read+' · '+(which===-1?'640 × 480':names[which]):t('Waiting for RGB','等待程序读图'));
    labels.hidden=!s.counts;
    swatches.forEach((el,i)=>{
      const n=s.counts?.[i]??'';
      txt(el,n);el.setAttribute('aria-pressed',String(i===which));
      el.title=names[i]+' · '+n+' px';
      el.setAttribute('aria-label',el.title);
    });
    draw.clearRect(0,0,640,480);
    const loc=s.hit||s.aim;
    const fitting=(s.source===21||s.source===22)&&s.area;
    if(fitting){
      // Python supplied the extrema of the candidate rectangle projected
      // on its actual trial axes. Invert the 1 mm per pixel calibration.
      const [a,,u0,u1,v0,v1]=s.area,c=Math.cos(a),d=Math.sin(a);
      draw.beginPath();
      for(const [u,v] of [[u0,v0],[u0,v1],[u1,v1],[u1,v0]])
        draw.lineTo(320+c*u-d*v,240-d*u-c*v);
      draw.closePath();draw.strokeStyle='#142630';draw.lineWidth=5;draw.stroke();
      draw.strokeStyle='#fbfabe';draw.lineWidth=2;draw.stroke();
    }else if(loc&&Number.isFinite(loc[0])){
      const x=320+loc[0],y=240-loc[1];
      draw.strokeStyle='#fff';draw.lineWidth=2;
      draw.beginPath();draw.arc(x,y,23,0,2*Math.PI);
      draw.moveTo(x-31,y);draw.lineTo(x+31,y);draw.moveTo(x,y-31);draw.lineTo(x,y+31);
      draw.stroke();
    }
    txt(fit,fitting?fixed(s.area[0]*180/Math.PI)+'° · '+fixed(s.area[1])+' mm²':
      loc&&Number.isFinite(loc[0])?'x '+fixed(loc[0])+' · y '+fixed(loc[1])+' mm':
      s.counts?t('Mask pixel counts','掩码像素数'):'');
  }
  function update(s){
    observed=s;
    if(!s.read){bits=pixels=null;choice=-1}
    if(s.image&&s.image!==pixels)bits=null;
    if(s.masks)bits=s.masks;
    paint();
  }
  return {panel,update};
}
export function studio(view,id,initial){
  const t=(en,zh)=>initial.zh?zh:en;
  const {meta,options}=initial,{task,revision}=options;
  const bud=task==='bud',idle=revision==='idle',letters=['disturbed','letters'].includes(task);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.003,5);
  scene.background=new T.Color(0x22313d);camera.up.set(0,0,1);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement,overlay=create('canvas','tt-overlay'),ink=overlay.getContext('2d');
  canvas.className='robot-view';
  canvas.setAttribute('aria-label',t('Orbit the MuJoCo scene by dragging.','拖动观察 MuJoCo 场景。'));
  const hud=create('div','tt-hud'),tag=create('b','tt-tag'),detail=create('span','tt-detail');
  const views=create('div','tt-views');
  hud.append(tag,detail);view.replaceChildren(canvas,overlay,hud,views);
  const sensor=cameraPanel(view,t);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.085;controls.maxDistance=2.3;controls.enablePan=false;
  controls.maxPolarAngle=Math.PI/2-.035;
  scene.add(new T.HemisphereLight(0xf0f7ff,0xe3e7ea,1.64));
  const light=new T.DirectionalLight(0xfff7ee,2.05);
  light.position.set(.28,-.34,.86);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-.5,right:.5,top:.5,bottom:-.5,near:.06,far:1.9});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.00012;light.shadow.normalBias=.0002;
  light.shadow.mapSize.set(1024,1024);scene.add(light);
  const mat=new T.Matrix4();
  const meshes=meta.geom.map((name,i)=>{
    const rgba=meta.rgba.slice(i*4,i*4+3),rgb=new T.Color().setRGB(...rgba,T.SRGBColorSpace);
    const material=name==='desk'?new T.MeshStandardMaterial({map:table(),roughness:.93}):
      new T.MeshStandardMaterial({color:rgb,roughness:.64,metalness:name[0]==='p'?.07:0});
    const mesh=new T.Mesh(geometry(meta,i),material);
    mesh.castShadow=name!=='desk';mesh.receiveShadow=true;scene.add(mesh);
    return mesh;
  });
  const grippers=[guide('#5af2dc'),guide('#ffc172')];
  grippers.forEach(g=>scene.add(g.rails));
  const trails=initial.tt.paths.map((_,i)=>trail(letters?['#94d7ff','#74f6be','#ffc8ba','#fff4a5'][i]:'#fff5b8'));
  trails.forEach(o=>scene.add(o.line));
  const arm=[0,1].map(i=>meta.body.indexOf('arm'+i)),item=meta.body.indexOf('item0');
  const bottom=meta.geom.indexOf('bottom'),plate=meta.geom.indexOf('plate');
  const pads=[0,1].map(i=>[0,1].map(j=>meta.geom.indexOf('p'+i+j)));
  const face=meta.geom_bodyid.indexOf(meta.body.indexOf('face'));
  const target=letters?meta.body.indexOf('guide'):item;
  let s=initial.tt,mode=0,w=1,h=1,manual=false,placing=false,dead=false;
  function at(index){return v3().fromArray(s.bodies,3*index)}
  const modes=[t('All','全景'),t('Close','近看'),t('Side','侧面'),'RGB'];
  const buttons=modes.map((title,i)=>{
    const b=create('button','');txt(b,title);views.append(b);
    b.onclick=()=>{mode=i;home()};return b;
  });
  function focus(){
    if(mode===0)return v3(0,.012,h<335?.096:.077);
    if(bottom!==-1){
      const p=meshes[bottom].position;
      return v3(p.x-(bud?.018:0),p.y+.013,bud?(h<345?.117:.1):.07);
    }
    if(letters){
      const p=at(target);return v3(p.x,p.y,.033);
    }
    return at(item);
  }
  function place(){
    if(mode===3||manual)return;
    placing=true;
    const center=focus(),aspect=w/h;
    const eye=mode===0?v3(.22,-.91,.83):
      task==='cube'?(mode===1?v3(.88,-.63,.42):v3(1,0,.1)):
      mode===1?v3(.44,-.77,.43):v3(0,-1,.11);
    const width=mode===0?.76:letters?.42:bud?.273:task==='cube'?.23:.29;
    const height=mode===0?.55:letters?.30:bud?(h<345?.312:.291):.255;
    const dist=Math.max(width/aspect,height)/(2*Math.tan(camera.fov*Math.PI/360));
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(eye.normalize(),dist);
    controls.update();placing=false;
  }
  function project(p){
    p.project(camera);
    if(p.z<0||p.z>1||Math.abs(p.x)>1.1||Math.abs(p.y)>1.1)return null;
    return [(.5+.5*p.x)*w,(.5-.5*p.y)*h];
  }
  function marker(p,label,col,dot=false){
    const a=project(p);if(!a)return;
    const [x,y]=a;
    ink.strokeStyle=col;ink.fillStyle=col;ink.lineWidth=1.6;
    if(dot){
      ink.beginPath();ink.arc(x,y,4,0,Math.PI*2);ink.fill();
      ink.strokeStyle='#ff5a26';ink.beginPath();ink.arc(x,y,7,0,Math.PI*2);ink.stroke();return;
    }
    const yy=y>56?y-20:y+19;
    if(x<11||x>w-11||yy<10||yy>h-38)return;
    ink.beginPath();ink.moveTo(x,y);ink.lineTo(x,yy);ink.stroke();
    ink.beginPath();ink.arc(x,yy,9,0,2*Math.PI);ink.fillStyle='#19282eef';ink.fill();
    ink.fillStyle=col;ink.font='bold 11px system-ui';ink.textAlign='center';ink.textBaseline='middle';ink.fillText(label,x,yy);
  }
  function annotations(){
    ink.clearRect(0,0,w,h);
    grippers.forEach(({rails},i)=>marker(rails.localToWorld(v3(0,0,.036)),i?'R':'L',i?'#ffcf85':'#84fff2'));
    if(plate!==-1){
      const p=meshes[plate],end=p.localToWorld(v3(-.034,-.035,0));
      const a=project(end.clone()),b=project(p.localToWorld(v3(.034,-.035,0)));
      if(a&&b){
        ink.strokeStyle='#fff1a0';ink.lineWidth=2;
        ink.beginPath();ink.moveTo(...a);ink.lineTo(...b);ink.stroke();
        if(mode!==0&&b[0]<w-80&&b[1]>64&&b[1]<h-46){
          ink.font='600 11px system-ui';ink.textAlign='left';ink.textBaseline='middle';
          const name=mm(end.z)+' mm';const n=ink.measureText(name).width;
          ink.fillStyle='#243335ee';ink.fillRect(b[0]+5,b[1]-9,n+10,18);
          ink.fillStyle='#fff1a0';ink.fillText(name,b[0]+10,b[1]);
        }
      }
    }

    if(face>=0){
      // The ray is rigidly attached to the orange hinged body.
      const m=meshes[face];
      const c=project(m.localToWorld(v3(.0101,0,0)));
      const u=project(m.localToWorld(v3(.0101,0,.024)));
      if(c&&u){
        ink.lineWidth=2.5;ink.strokeStyle='#fff1b4';ink.beginPath();
        ink.moveTo(...c);ink.lineTo(...u);ink.stroke();
        ink.fillStyle=ink.strokeStyle;ink.beginPath();ink.arc(...u,3,0,Math.PI*2);ink.fill();
      }
    }
    if(s.push&&s.tick>=s.push.at&&s.tick<=s.push.at+4){
      const from=at(item+s.push.item);from.z+=.016;
      const to=from.clone().addScaledVector(v3(...s.push.force,0),.067);
      const c=project(from),u=project(to);
      if(c&&u){
        const [x,y]=u,angle=Math.atan2(y-c[1],x-c[0]);
        ink.save();ink.lineCap='round';ink.strokeStyle='#fff4b8';ink.lineWidth=3;
        ink.beginPath();ink.moveTo(...c);ink.lineTo(x,y);
        for(const d of [-.52,.52]){
          ink.moveTo(x,y);ink.lineTo(x-9*Math.cos(angle+d),y-9*Math.sin(angle+d));
        }
        ink.stroke();ink.restore();
      }
    }
    for(const [a,b,x,y,z,f] of s.contacts){
      const name=meta.body[meta.geom_bodyid[a===plate?b:a]];
      if((a===plate||b===plate)&&name!=='case'&&f>0)marker(v3(x,y,z),'','#fff8d2',true);
    }
  }
  function status(){
    const {first,verdict:v}=s;
    hud.dataset.pass=v?String(v.passed):'';
    const z=mm(at(item).z)+' mm';
    const moving=s.command&&s.active==='target';
    const height=s.command?fixed(s.command[0][2])+' mm':'';
    let a='',b='';
    if(v){
      a=describe(v.reason,t);
      b=v.ticks+' × 10 ms'+(v.error_mm?.length?' · '+t('error ','误差 ')+v.error_mm.join(' / ')+' mm':'');
      if(bud&&first.left)b=time(first.bud||first.left)+' · '+t('lid contact','触盖');
      if(task==='disturbed'&&v.push_mm)b=t('Push ','推移 ')+v.push_mm.join(' / ')+' mm';
    }else if(idle){
      a=t('Home commands','归位指令');b=s.tick+' / 30';
    }else if(s.active==='frame'||s.active==='masks'||s.area&&s.active==='set'&&s.source===21){
      a='RGB #'+s.read;
      b=s.active==='frame'?'640 × 480':s.active==='masks'?s.counts.filter(Boolean).length+t(' masks with pixels',' 个非空掩码'):
        fixed(s.area[0]*180/Math.PI)+'° · '+fixed(s.area[1])+' mm²';
    }else if(bud){
      a=(revision==='before'?'120':'185')+' mm · '+t('carry','搬运高度');
      if(first.right)a=time(first.right)+' · '+t('Right pad on lid','右垫触盖');
      else if(first.left)a=time(first.left)+' · '+t('Left pad on lid','左垫触盖');
      else if(first.bud)a=time(first.bud)+' · '+t('Earbud on lid','耳机触盖');
      else if(s.rim!=null)a=time(s.rim)+' · '+t('Over left edge','越过左沿');
      b=t('Earbud z ','耳机高度 ')+z+(moving?' · L → '+height:'');
    }else if(task==='cube'){
      a=t('Layer ','转层 ')+fixed(s.hinge*180/Math.PI)+'°';
      b=s.withdrawn?t('Clear of the layer','已撤出转层'):t('Core z ','主体高度 ')+z;
    }else if(task==='markers'){
      a=t('Pen heights','两支笔的高度');
      b=[item,item+1].map(j=>mm(at(j).z)).join(' / ')+' mm';
    }else{
      a=task==='disturbed'?t('Pushes ','推移 ')+s.pushes.length+'/2':t('Letter heights','字母高度');
      b=s.pushes.length?s.pushes.map(x=>'JEPA'[x.item]+' '+(x.mm!=null?fixed(x.mm)+' mm':time(x.at))).join(' · '):
        [0,1,2,3].map(i=>fixed(at(item+i).z*1000,0)).join(' / ')+' mm';
      if(s.push&&s.tick<=s.push.at+4)
        b='JEPA'[s.push.item]+' · '+fixed(Math.hypot(...s.push.force),2)+' N';
    }
    txt(tag,a);txt(detail,b);
  }
  function render(){
    if(dead||mode===3)return;
    renderer.render(scene,camera);annotations();
  }
  function paint(){
    meshes.forEach((m,i)=>move(m,s.pos,s.rot,i,mat));
    grippers.forEach(({rails,set},i)=>{
      move(rails,s.bodies,s.frames,arm[i],mat);
      const [l,r]=pads[i].map(j=>rails.position.distanceTo(meshes[j].position));
      set(l,r);
    });
    trails.forEach((o,i)=>o.set(s.paths[i]));
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
    sensor.panel.hidden=mode!==3;hud.hidden=mode===3;
    if(mode===3)sensor.update(s);
    status();place();render();
  }
  function home(){manual=false;paint()}
  function resize(){
    w=Math.max(1,view.clientWidth);h=Math.max(1,view.clientHeight);
    const p=Math.min(devicePixelRatio||1,2);
    renderer.setPixelRatio(p);renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    overlay.width=Math.round(w*p);overlay.height=Math.round(h*p);ink.setTransform(p,0,0,p,0,0);
    home();
  }
  const ro=new ResizeObserver(resize);ro.observe(view);
  controls.addEventListener('start',()=>{manual=true});
  controls.addEventListener('change',()=>{if(!placing)render()});
  function pose(next){
    const old=s;s=next.tt;
    if(!s)return;
    if(next.checkpoint&&next.reset&&mode===0&&!manual&&
      (bud&&(s.first.bud!=null||s.rim!=null)||task==='cube'||task==='disturbed'))mode=1;
    if(next.reset&&!next.checkpoint&&mode!==3)mode=0;
    if(mode!==3&&(s.image||s.masks||!s.read&&old?.read))sensor.update(s);
    paint();
  }
  function destroy(){
    dead=true;ro.disconnect();controls.dispose();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    light.shadow.dispose();renderer.dispose();
  }
  resize();
  return {pose,home,destroy};
}
