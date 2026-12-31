// Display only. Positions and link axes come from the unmodified arm.chain.
// The gripper boxes use eyes.View's head-mask envelopes. Robot shells and the
// work surface are illustrative and never go into the RGB policy.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {RoundedBoxGeometry} from '../copula/RoundedBoxGeometry.js';

const V=(...xyz)=>new T.Vector3(...xyz),up=V(0,0,1),yAxis=V(0,1,0);
const sides=['left','right'],axes=[2,1,1,1,2,0],radii=[.05,.044,.039,.034,.032,.029];
const colors={body:'#c1cec9',light:'#eef0e8',joint:'#27373b',dark:'#132128',steel:'#647e80',
  panel:'#3c535a',rim:'#345361',amber:'#ff9a5c',mint:'#8ce7ba',cold:'#7da5ba',black:'#0a1419'};
function point(m){return V(m[0],m[1],m[2])}
function column(m,i){return V(m[i+3],m[i+6],m[i+9])}
const baseXY=([x,y])=>[x,y,.009];

export function setupScene(canvas,signal,pause){
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!context)return topOnly(canvas,signal);
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  const world=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.005,10);
  world.background=new T.Color('#111b1b');
  camera.up.copy(up);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableDamping=false;controls.enableZoom=false;
  controls.minPolarAngle=.012;controls.maxPolarAngle=Math.PI*.48;
  const ambient=new T.HemisphereLight(0xf9fff9,0x90a3ac,1.95);
  ambient.position.set(0,0,1);world.add(ambient);
  function sun(x,y,z,strength,color){
    const light=new T.DirectionalLight(color,strength);
    light.position.set(x,y,z);world.add(light);
  }
  sun(-1.4,-1.6,2.7,2.12,0xfff7e8);sun(1.1,1.8,.97,1.35,0xd3ebff);
  const materials=new Map(),geometries=new Map();
  function geometry(id,make){
    if(!geometries.has(id))geometries.set(id,make());return geometries.get(id);
  }
  function material(c){
    if(c.isMaterial)return c;
    const value=colors[c]||c;
    if(!materials.has(value)){
      const paint=value.startsWith('!')?new T.MeshBasicMaterial({color:value.slice(1)}):
        new T.MeshStandardMaterial({color:value,metalness:.14,roughness:.59});
      materials.set(value,paint);
    }
    return materials.get(value);
  }
  function group(parent){
    const result=new T.Group();parent.add(result);return result;
  }
  function part(parent,g,c,xyz=[0,0,0]){
    const model=new T.Mesh(g,material(c));model.position.fromArray(xyz);parent.add(model);return model;
  }
  const boxG=geometry('box',()=>new T.BoxGeometry(1,1,1));
  function box(parent,dims,p,c,r=0){
    const mesh=part(parent,r?geometry('r'+dims+','+r,()=>new RoundedBoxGeometry(...dims,2,r)):boxG,c,p);
    if(!r)mesh.scale.fromArray(dims);
    return mesh;
  }
  const round=geometry('tube',()=>new T.CylinderGeometry(1,1,1,28));
  function cylinder(parent,r,length,p,c){
    const mesh=part(parent,round,c,p);mesh.scale.set(r,length,r);mesh.rotation.x=Math.PI/2;return mesh;
  }
  function disk(parent,r,p,c){
    const m=part(parent,geometry('disk',()=>new T.CircleGeometry(1,48)),c,p);m.scale.set(r,r,1);return m;
  }
  function ring(parent,r,c,thickness=.002){
    return part(parent,geometry('ring'+r+thickness,()=>new T.TorusGeometry(r,thickness,8,48)),c);
  }
  function segment(mesh,a,b,r){
    const span=b.clone().sub(a);
    mesh.scale.set(r,span.length(),r);
    mesh.position.lerpVectors(a,b,.5);mesh.quaternion.setFromUnitVectors(yAxis,span.normalize());
  }

  // A table at Z=0 and the fixture's far edge Y=617 mm. The dimensions of
  // the other edges are framing choices. Only paint() defines the surfaces.
  const table=group(world);
  box(table,[1.41,1.198,.051],[0,.02,-.028],'#202e32',.016);
  box(table,[1.38,.39,.020],[0,.414,-.011],'#2a3a3d',.008);
  box(table,[1.38,.426,.008],[0,-.005,-.004],'#2b4141');
  for(let i=-6;i<=6;i++){
    box(table,[.0015,.423,.0016],[i*.1,-.005,.0008],'#365250');
    box(table,[.002,i%2?.015:.027,.002],[i*.1,-.202,.0013],'#6a8884');
  }
  for(const y of [-.219,.209]){
    box(table,[1.39,.018,.013],[0,y,-.003],'#526565',.003);
    for(let i=-5;i<6;i++)box(table,[.060,.001,.002],[i*.12,y,.004],'#99aca7');
  }
  box(table,[1.404,.018,.013],[0,.617,.002],'#2e57a8',.004);
  const arrows=group(table);
  for(const x of [-.55,-.4,-.25,-.1,.1,.25,.4,.55])for(const k of [-1,1]){
    const a=box(arrows,[.042,.006,.0018],[x,.153+k*.009,.0018],'#6e8f87',.0007);
    a.rotation.z=-k*.51;
  }
  const statusMat=material('!#91e0c1');
  const shade=new T.MeshBasicMaterial({color:0x091717,transparent:true,opacity:.30,depthWrite:false});
  materials.set('shade',shade);
  function robot(name){
    const root=group(world),accent=material(name==='right'?'#70cdb8':'#83a9c2');
    const base=group(root);
    box(base,[.16,.143,.020],[0,0,.010],'steel',.008);
    cylinder(base,.068,.027,[0,0,.024],'joint');
    cylinder(base,.052,.025,[0,0,.042],'body');
    for(const x of [-.064,.064])for(const y of [-.052,.052])cylinder(base,.006,.003,[x,y,.021],'dark');
    ring(base,.063,accent,.002).position.z=.038;
    const links=[],joints=[];
    for(let i=0;i<6;i++){
      const radius=radii[i]*.76;
      const core=cylinder(root,radius,1,[0,0,0],i===5?'joint':'body');
      const inset=cylinder(root,radius,1,[0,0,0],'panel');
      const stripe=cylinder(root,radius,1,[0,0,0],accent);
      links.push({radius,core,inset,stripe});
      const pivot=group(root);
      cylinder(pivot,radius*1.11,radius*2.18,[0,0,0],'joint');
      for(const k of [-1,1]){
        cylinder(pivot,radius*1.06,radius*.31,[0,0,k*radius*.93],'light');
        cylinder(pivot,radius*.84,radius*.20,[0,0,k*radius*1.13],'steel');
        cylinder(pivot,radius*.57,radius*.19,[0,0,k*radius*1.18],'dark');
        ring(pivot,radius*.70,accent,radius*.063).position.z=k*radius*1.24;
      }
      joints.push(pivot);
    }
    const tool=group(root);
    box(tool,[.079,.091,.052],[.041,0,0],'joint',.009);
    box(tool,[.052,.093,.036],[.042,0,0],'body',.006);
    box(tool,[.014,.113,.042],[.083,0,0],'steel',.004);
    box(tool,[.021,.070,.024],[.08484,0,.05094],'dark',.005);
    box(tool,[.031,.021,.032],[.077,0,.029],'joint',.003);
    const lens=cylinder(tool,.0085,.003,[.096,0,.05094],accent);lens.rotation.set(0,0,Math.PI/2);
    const fingers=[-1,1].map(s=>{
      const jaw=group(tool);
      box(jaw,[.038,.018,.024],[.106,.009*s,0],'joint',.002);
      box(jaw,[.030,.010,.024],[.137,.005*s,0],'light',.002);
      box(jaw,[.024,.002,.022],[.137,.001*s,0],accent);
      return jaw;
    });
    const shadow=disk(world,.075,[0,0,.003],shade);
    const halo=ring(world,.024,statusMat,.0016);
    const tip=part(tool,geometry('dot',()=>new T.SphereGeometry(.005,13,8)),statusMat,[.145,0,0]);
    return function draw(data,active){
      const links3=data.links,origin=point(links3[0]);base.position.copy(origin);
      for(let i=0;i<6;i++){
        const a=point(links3[i]),b=point(links3[i+1]),s=links[i];
        segment(s.core,a,b,s.radius*.9);
        segment(s.inset,a.clone().lerp(b,.26),a.clone().lerp(b,.42),s.radius*.93);
        segment(s.stripe,a.clone().lerp(b,.39),a.clone().lerp(b,.43),s.radius*.94);
        joints[i].position.copy(b);joints[i].quaternion.setFromUnitVectors(up,column(links3[i+1],axes[i]).normalize());
      }
      const m=links3[6];
      tool.position.copy(point(m));
      tool.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(column(m,0),column(m,1),column(m,2)));
      fingers[0].position.y=-.044*data.gap;fingers[1].position.y=.044*data.gap;
      shadow.position.set(...data.tcp.slice(0,2),.003);
      const r=.057+.05*data.tcp[2];shadow.scale.set(r,r,1);
      halo.position.set(...data.tcp.slice(0,2),.0041);
      halo.visible=tip.visible=active;
    };
  }
  const robots={left:robot('left'),right:robot('right')};
  function token(name){
    const g=group(world);
    function tile(w,h,z,color,dy=0,depth=.001){
      box(g,[w,h,depth],[0,dy,z-depth/2],color,Math.min(.003,depth/5));
    }
    if(name==='phone'){
      tile(.047,.117,.017,'#53546b',0,.017);
      tile(.033,.028,.0175,'#7a968b',.021);tile(.032,.012,.0175,'#cad3c6',-.025);
    }else if(name==='display'){
      cylinder(g,.030,.009,[0,0,.0045],'#92dc40');tile(.020,.018,.0095,'#7e8380');
    }else if(name==='cup'){
      cylinder(g,.05,.092,[0,0,.046],'#dfdddc');tile(.015,.02,.0925,'#342724');
    }else if(name==='handle'){
      tile(.038,.148,.026,'#30c96a',0,.026);tile(.065,.049,.0259,'#30c96a',.05,.0259);
    }else if(name==='upright'){
      tile(.052,.046,.1,'#e1dedc',.048,.1);tile(.038,.055,.1005,'#0a0887',0,.1005);
    }else if(name==='dish'){
      cylinder(g,.064,.03,[0,0,.015],'#e2e0dd');ring(g,.061,'#f8f5e9',.002).position.z=.03;
    }
    g.visible=false;
    return g;
  }
  const tokens=Object.fromEntries(['phone','display','cup','handle','upright','dish'].map(x=>[x,token(x)]));
  const aim=ring(world,.037,'!#ffb079',.003),cross=group(world);
  box(cross,[.045,.003,.002],[0,0,0],'!#ffb079');box(cross,[.003,.045,.002],[0,0,0],'!#ffb079');
  const ik=group(world);ring(ik,.018,'!#fbaf71',.002);
  ring(ik,.018,'!#fbaf71',.002).rotation.x=Math.PI/2;
  let width=0,height=0,state,view='full',lastMode,side;
  function render(){if(state&&width&&height)renderer.render(world,camera)}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false)}
    const close=view==='near',ratio=w/h;
    const span=Math.max(close?.54:.815,(close?.84:1.38)/ratio);
    camera.left=-span*ratio/2;camera.right=span*ratio/2;
    camera.top=span/2;camera.bottom=-span/2;
    camera.updateProjectionMatrix();
  }
  function orient(){
    const sign=side==='right'?1:-1;
    if(view==='top'){
      controls.target.set(0,-.125,.06);camera.position.set(0,-.15,2.3);
    }else if(view==='near'){
      controls.target.set(sign*.08,-.07,.13);camera.position.set(-sign*.77,-1.3,.84);
    }else{
      controls.target.set(0,-.135,.134);camera.position.set(-sign*.52,-1.7,1.83);
    }
    controls.update();
  }
  const observer=new ResizeObserver(()=>{resize();render()});
  observer.observe(canvas);
  controls.addEventListener('change',render);controls.addEventListener('start',pause);
  signal.addEventListener('abort',()=>{
    observer.disconnect();controls.dispose();
    for(const obj of [...materials.values(),...geometries.values()])obj.dispose();
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  return {webgl:true,paint(s,v,force=false){
    state=s;view=v;if(!s)return;
    const changed=side!==s.side||view!==lastMode||force;
    side=s.side;lastMode=view;
    for(const key of sides)robots[key](s.arms[key],side===key);
    arrows.scale.x=side==='right'?1:-1;
    arrows.visible=s.case!=='lift';
    for(const g of Object.values(tokens))g.visible=false;
    for(const obj of s.objects){
      const g=tokens[obj.name];g.visible=true;
      g.position.set(obj.x,obj.y,0);g.rotation.z=obj.yaw;
    }
    const e=s.e,goal=e.reference||(['track','score','match','plan','decision'].includes(e.kind)?e.xy:null);
    aim.visible=cross.visible=!!goal;
    if(goal){
      cross.position.fromArray(baseXY(goal));aim.position.copy(cross.position);
      const mark=s.items.find(a=>Math.hypot(a.xy[0]-goal[0],a.xy[1]-goal[1])<.03);
      if(mark&&!e.reference)aim.position.z=Math.max(aim.position.z,mark.h+.005);
      cross.position.z=aim.position.z;
    }
    ik.visible=e.kind==='ik';
    if(ik.visible)ik.position.fromArray(e.point);
    resize();if(changed)orient();render();
  }};
}

// Browsers without WebGL2 retain an explicitly labelled XY projection.
function topOnly(canvas,signal){
  const ctx=canvas.getContext('2d');
  let state;
  function draw(){
    if(!state)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    canvas.width=w*2;canvas.height=h*2;
    const s=2*Math.min(w/1.4,h/.98);
    ctx.setTransform(s,0,0,-s,w,h-.09*s);
    ctx.fillStyle='#253a39';ctx.fillRect(-.7,-.55,1.4,.99);
    ctx.fillStyle='#3e5453';ctx.fillRect(-.67,-.22,1.34,.43);
    for(const o of state.objects){
      ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.yaw);
      ctx.fillStyle='#e6ccb0';ctx.fillRect(-.028,-.053,.056,.106);ctx.restore();
    }
    for(const k of sides){
      const a=state.arms[k];ctx.strokeStyle=k===state.side?'#aaffcf':'#8ab6d1';ctx.lineWidth=.032;
      ctx.beginPath();for(const p of a.links)ctx.lineTo(p[0],p[1]);
      ctx.lineTo(...a.tcp.slice(0,2));ctx.stroke();
      ctx.fillStyle='#ff9756';ctx.beginPath();ctx.arc(a.tcp[0],a.tcp[1],.016,0,2*Math.PI);ctx.fill();
    }
  }
  const r=new ResizeObserver(draw);r.observe(canvas);
  signal.addEventListener('abort',()=>r.disconnect(),{once:true});
  return {webgl:false,paint(s){state=s;draw()}};
}
