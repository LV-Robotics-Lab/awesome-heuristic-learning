import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {width as W,height as H,xy} from './events.js';

const scale=30;
const center=n=>xy(n).map(q=>q+.5);
const pos=n=>[n%W-(W-1)/2,Math.floor(n/W)-(H-1)/2];
const mix=(a,b,t)=>a+(b-a)*t;
const orange='#ef5525',blue='#2764c6';
const tau=2*Math.PI;
function circle(ctx,x,y,r,color){
  ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
}
function line(ctx,route,color,size,dash=[]){
  ctx.strokeStyle=color;ctx.lineWidth=size;ctx.setLineDash(dash);
  ctx.beginPath();
  for(const i of route)ctx.lineTo(...center(i));
  ctx.stroke();ctx.setLineDash([]);
}
function world(run){
  const known=new Int16Array(W*H).fill(32767);
  run.scans.forEach(([,added],i)=>{for(const c of added)known[c]=i});
  const free=new Set(run.free);
  const surface=document.createElement('canvas');
  surface.width=W*scale;surface.height=H*scale;
  const c=surface.getContext('2d');
  c.scale(scale,scale);
  const trail=run.scans.map(s=>s[0]);
  let id='';
  function update(e,sensor,against){
    const status=[e.move,e.seen,e.group.d,e.option,e.selected,sensor,!!against,e.kind==='reward'].join('.');
    if(id===status)return false;
    id=status;
    c.fillStyle=sensor?'#324350':'#b9cacf';
    c.fillRect(0,0,W,H);
    for(let i=0;i<W*H;i++){
      const [x,y]=xy(i);
      const viewed=known[i]<=e.seen;
      if(!viewed&&sensor)continue;
      const open=free.has(i);
      c.fillStyle=open?viewed?known[i]===e.seen?'#9de6d1':'#f7f4e8':'#cad8da':
        viewed?'#536570':'#8c9fa6';
      c.fillRect(x+.017,y+.017,.973,.973);
      if(open){
        // Short, local contact shadows keep openings legible from above.
        const blocked=j=>!free.has(j)&&(!sensor||known[j]<=e.seen);
        c.fillStyle='#132f441b';
        if(blocked(i-W))c.fillRect(x,y,1,.23);
        if(blocked(i-1))c.fillRect(x,y,.15,1);
      }
    }
    c.lineJoin='round';c.lineCap='round';
    const alt=against?.scans;
    const home=trail[0];
    if(e.seen>=0){
      const actual=trail.slice(0,e.seen+1);
      line(c,actual,'#fff9ed',.41);
      line(c,actual,orange,.24);
      for(const n of actual)circle(c,...center(n),.15,orange);
      circle(c,...center(home),.4,'#fff');
      circle(c,...center(home),.25,'#314b53');
    }
    if(!sensor&&alt&&e.seen>=0){
      const path=alt.slice(0,e.seen+1).map(x=>x[0]);
      line(c,path,'#fff9',.24,[.31,.34]);
      line(c,path,blue,.15,[.31,.34]);
      circle(c,...center(path.at(-1)),.51,'#fff');
      circle(c,...center(path.at(-1)),.35,blue);
    }
    const d=run.decisions[e.group.d];
    const active=d?.paths[e.option];
    if(active){
      const path=[trail[e.seen],...active.slice(e.seen-d.at)];
      line(c,path,'#fffdf9c9',.28);
      line(c,path,'#cd4321',.135,[.34,.33]);
    }
    return true;
  }
  function pose(e,progress){
    const now=trail[e.move];
    let next=trail[e.move+1];
    if(e.move===0&&e.group.d<0)next=now-W;
    const prev=trail[Math.max(0,e.move-1)],fraction=e.kind==='move'?progress:1;
    const [x,y]=pos(prev),[nx,ny]=pos(now);
    const [a,b]=pos(e.move?prev:now),[u,v]=pos(e.move?now:next??now-W);
    return [mix(x,nx,fraction),mix(y,ny,fraction),Math.atan2(a-u,b-v)];
  }
  return {update,surface,pose,known,free,decisions:run.decisions};
}

function quad(parent){
  const group=new T.Group();
  parent.add(group);
  const body=new T.Group();
  group.add(body);
  const rotors=[];
  const mat=(color,extra)=>new T.MeshStandardMaterial({color,roughness:.58,metalness:.1,...extra});
  const frame=mat(0x132431),shell=mat(0xff652b),tip=mat(0xfaf4df),hub=mat(0x465865);
  const disc=mat(0x283238,{transparent:true,opacity:.18,side:T.DoubleSide});
  function part(g,m,x,y,z,root=body){
    const mesh=new T.Mesh(g,m);
    mesh.position.set(x,y,z);root.add(mesh);return mesh;
  }
  function pod(x,y,z,r,material,sx=1,sy=1,sz=1){
    const p=part(new T.SphereGeometry(r,18,10),material,x,y,z);
    p.scale.set(sx,sy,sz);return p;
  }
  for(const sign of [-1,1]){
    const arm=part(new T.BoxGeometry(2.34,.13,.15),frame,0,.05,0);
    arm.rotation.y=sign*Math.PI/4;
    for(const side of [-1,1]){
      const [x,z]=[.78*sign,.78*side];
      part(new T.CylinderGeometry(.155,.13,.36,14),hub,x,.09,z);
      const hoop=part(new T.TorusGeometry(.61,.048,8,32),frame,x,.22,z);
      hoop.rotation.x=Math.PI/2;
      const blur=part(new T.CircleGeometry(.57,32),disc,x,.245,z);
      blur.rotation.x=-Math.PI/2;
      const rotor=new T.Group();
      rotor.position.set(x,.28,z);body.add(rotor);
      rotors.push(rotor);
      const blade=part(new T.SphereGeometry(.57,16,8),frame,0,0,0,rotor);
      blade.scale.set(1,.057,.18);
      part(new T.CylinderGeometry(.114,.114,.09,12),z<0?shell:tip,x,.34,z);
    }
  }
  pod(0,0,0,.49,frame,1,.54,1.55);
  pod(0,.22,-.04,.45,shell,1,.48,1.5);
  part(new T.BoxGeometry(.46,.04,.13),tip,0,.395,-.21);
  pod(0,.01,-.66,.18,frame,1.25,.85,1);
  pod(0,0,-.77,.12,tip);
  const shadow=part(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({
    color:0x162c33,transparent:true,opacity:.19,depthWrite:false
  }),.14,-.94,.19,group);
  shadow.rotation.x=-Math.PI/2;
  return (x,z,angle,clock)=>{
    group.position.set(x,.97,z);
    body.rotation.y=angle;
    rotors.forEach((r,i)=>r.rotation.y=(i%2?1:-1)*(clock*.023+.5*i));
  };
}

function flat(canvas){
  const c=canvas.getContext('2d');
  let sx=0,sy=0,x0=0,y0=0;
  return {
    render(map,e,f,mode,alt,time){
      map.update(e,mode==='sensor',alt);
      const [x,y,angle]=map.pose(e,f);
      c.fillStyle='#aabbc5';c.fillRect(0,0,canvas.width,canvas.height);
      const unit=Math.min(canvas.width/(W+1),canvas.height/(H+1))*(mode==='follow'?2:1);
      c.save();c.translate(canvas.width/2,canvas.height/2);c.scale(unit,unit);
      if(mode==='follow')c.translate(-x,-y);
      sx=unit/canvas.width;sy=unit/canvas.height;
      x0=mode==='follow'?x:0;y0=mode==='follow'?y:0;
      c.drawImage(map.surface,-W/2,-H/2,W,H);
      c.translate(x,y);c.rotate(-angle);c.lineWidth=.18;
      c.fillStyle='#14212c';c.fillRect(-1,-.13,2,.26);
      for(const a of [-.75,.75])for(const b of [-.75,.75]){
        c.strokeStyle='#122733';c.beginPath();c.moveTo(0,0);c.lineTo(a,b);c.stroke();
        c.beginPath();c.arc(a,b,.61,0,tau);c.stroke();
        c.save();c.translate(a,b);c.rotate(time*.02*a);c.fillRect(-.58,-.1,1.16,.2);c.restore();
      }
      circle(c,0,0,.62,orange);circle(c,0,-.38,.14,'white');c.restore();
    },
    project(x,y){return [.5+(x-x0)*sx,.5+(y-y0)*sy]},
    resize(w,h){canvas.width=w*2;canvas.height=h*2},
    reset(){},dispose(){}
  };
}

function spatial(canvas,context,redraw){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-20,20,15,-15,.1,200);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,context});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setClearColor(0xabbec5);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableZoom=false;
  controls.minPolarAngle=.04;controls.maxPolarAngle=1.03;
  controls.maxAzimuthAngle=.85;controls.minAzimuthAngle=-.85;
  controls.target.set(0,0,0);
  camera.position.set(0,47,21);controls.update();
  controls.saveState();
  const light=new T.DirectionalLight(0xfff3d6,1.95);
  light.position.set(-12,19,-8);
  scene.add(new T.HemisphereLight(0xe5f6ff,0x617681,1.87),light);
  const surface=new T.CanvasTexture(document.createElement('canvas'));
  surface.colorSpace=T.SRGBColorSpace;
  surface.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
  const floor=new T.Mesh(new T.PlaneGeometry(W,H),new T.MeshBasicMaterial({map:surface}));
  floor.rotation.x=-Math.PI/2;
  const base=new T.Mesh(new T.BoxGeometry(W+.24,.42,H+.24),new T.MeshStandardMaterial({color:0x627783}));
  base.position.y=-.235;
  const walls=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial(),W*H);
  walls.frustumCulled=false;
  const transform=new T.Object3D(),color=new T.Color();
  const aircraft=quad(scene);
  scene.add(base,floor,walls);
  let oldMap,oldScan,aspect=1;
  const onChange=()=>redraw();
  controls.addEventListener('change',onChange);
  return {
    render(map,e,f,mode,alt,time){
      const sensor=mode==='sensor';
      if(map.update(e,sensor,alt)||oldMap!==map){
        surface.image=map.surface;surface.needsUpdate=true;
      }
      if(oldScan!==e.seen||oldMap!==map||sensor!==oldMap?.sensor){
        oldScan=e.seen;
        oldMap=map;map.sensor=sensor;
        walls.count=0;
        for(let i=0;i<W*H;i++){
          if(map.free.has(i))continue;
          const known=map.known[i]<=e.seen;
          if(!known&&sensor)continue;
          const [x,z]=pos(i),height=known?.76:.51;
          transform.position.set(x,height/2,z);
          transform.scale.set(.992,height,.992);transform.updateMatrix();
          walls.setMatrixAt(walls.count,transform.matrix);
          walls.setColorAt(walls.count++,color.set(known?0x38505b:0x93a7af));
        }
        walls.instanceMatrix.needsUpdate=true;
        if(walls.instanceColor)walls.instanceColor.needsUpdate=true;
      }
      const [x,z,angle]=map.pose(e,f),track=mode==='follow';
      aircraft(x,z,angle,time);
      const offset=camera.position.clone().sub(controls.target);
      controls.target.set(track?x:0,0,track?z:0);camera.position.copy(controls.target).add(offset);
      const base=Math.abs(Math.sin(controls.getAzimuthalAngle()));
      const span=Math.max(36.2+base*19,(24+base*30)*aspect);
      camera.zoom=(track?2.2:1)*40/span;camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    },
    project(x,z){
      const p=new T.Vector3(x,0,z).project(camera);
      return [(p.x+1)*.5,(1-p.y)*.5];
    },
    resize(w,h){
      aspect=w/h;camera.top=20/aspect;camera.bottom=-20/aspect;
      camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    },
    reset(){controls.reset()},
    dispose(){
      controls.removeEventListener('change',onChange);controls.dispose();
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
      walls.dispose();surface.dispose();renderer.dispose();
    }
  };
}

export function mapScene(canvas,signal,inspect,t){
  let map,event,alternate,mode='map',fraction=1,time=0;
  // Project labels separately so neither the airframe nor nearby walls
  // can obscure which frontier the program is evaluating.
  let pins=[],group;
  function labels(){
    const d=map.decisions[event.group.d];
    if(group!==event.group){
      group=event.group;
      for(const pin of pins)pin.remove();
      pins=(d?.paths||[]).map((path,i)=>{
        const pin=document.createElement('button');
        pin.type='button';pin.className='ft-pin';pin.tabIndex=-1;
        pin.textContent=i+1;
        pin.title=t('Inspect target ','查看目标 ')+(i+1)+' · ('+xy(path.at(-1)).join(', ')+')';
        pin.addEventListener('click',()=>inspect(group.returns[i]));
        canvas.parentElement.append(pin);
        return pin;
      });
    }
    for(let j=0;j<pins.length;j++){
      const pin=pins[j],path=d.paths[j],focus=event.option===j;
      const [x,y]=renderer.project(...pos(path.at(-1)));
      pin.hidden=x<0||y<0||x>1||y>1||event.selected&&(!focus||event.seen>=d.at+path.length);
      if(pin.hidden)continue;
      pin.classList.toggle('active',focus);
      pin.style.left=(x*100).toFixed(3)+'%';pin.style.top=(y*100).toFixed(3)+'%';
    }
  }
  const draw=()=>{
    if(!map||!event||signal.aborted)return;
    renderer.render(map,event,fraction,mode,alternate,time);
    labels();
  };
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false});
  const renderer=context?spatial(canvas,context,draw):flat(canvas);
  const fit=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.resize(w,h);draw();
  };
  const observer=new ResizeObserver(fit);
  observer.observe(canvas);fit();
  signal.addEventListener('abort',()=>{observer.disconnect();renderer.dispose()},{once:true});
  return {
    set(run,other){
      event=null;
      map=run?.result?world(run):null;
      alternate=other?.result?other:null;
    },
    show(e,f,elapsed){event=e;fraction=f;time=elapsed;draw()},
    view(v){mode=v;draw()},
    reset(){renderer.reset();draw()},
    three:!!context
  };
}
