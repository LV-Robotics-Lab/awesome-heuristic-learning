import {studio as bodyStudio} from '../myo-body/studio.js?v=armm2';
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {colors} from './preset.js';
import {hud} from './hud.js';

const v=(a,i=0)=>new T.Vector3().fromArray(a,i*3);
const Y=new T.Vector3(0,1,0);
const C=x=>new T.Color(x);
const cold=C('#428b8d'),mild=C('#e78651'),hot=C('#ff4225');
function temperature(a){
  const f=Math.sqrt(Math.max(0,Math.min(1,a*4)));
  return f<.47?cold.clone().lerp(mild,f/.47):mild.clone().lerp(hot,(f-.47)/.53);
}
export function studio(view,id,initial){
  if(initial.anatomy?.group)return bodyStudio(view,id,initial);
  const a=initial.anatomy,world=new T.Scene(),camera=new T.PerspectiveCamera(24,1,.004,4);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';
  canvas.setAttribute('aria-label',a.zh?'右手骨骼、肌肉和五指目标':'Right hand, muscle paths and five goals');
  view.replaceChildren(canvas);
  const control=new OrbitControls(camera,canvas);
  control.enableDamping=false;control.minDistance=.09;control.maxDistance=2.1;
  const material=(color,roughness=.66)=>new T.MeshStandardMaterial({color,roughness});
  const light=new T.HemisphereLight('#fff4e7','#87aeac',1.35);world.add(light);
  const key=new T.DirectionalLight('#fff0db',2.1),rim=new T.DirectionalLight('#adcfe7',1.45);
  key.position.set(2,-3,5);rim.position.set(-3,1,1);
  world.add(key,rim,camera);
  const fill=new T.DirectionalLight('#fdf3e4',.73);
  fill.position.set(1,1,2);camera.add(fill);
  const bones=new T.Group();world.add(bones);
  for(const part of a.parts){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(part.vertex,3));
    g.setIndex(new T.BufferAttribute(part.faces,1));
    g.computeVertexNormals();
    const obj=new T.Mesh(g,material('#e9d6b0'));
    obj.matrixAutoUpdate=false;obj.userData.id=part.id;bones.add(obj);
  }
  const muscle=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),material('#ffffff',.53),initial.reach.wrap.length/3);
  muscle.frustumCulled=false;world.add(muscle);
  const dot=new T.SphereGeometry(.0028,18,12),ring=new T.TorusGeometry(.006,.00085,10,40);
  const markers=colors.map(color=>{
    const ink=new T.MeshBasicMaterial({color,depthTest:false,transparent:true,depthWrite:false});
    const tip=new T.Mesh(dot,ink),goal=new T.Mesh(ring,ink);
    const track=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
      new T.LineDashedMaterial({color,dashSize:.003,gapSize:.002,transparent:true,depthTest:false,depthWrite:false,opacity:.82}));
    track.renderOrder=4;tip.renderOrder=5;goal.renderOrder=6;
    world.add(track,tip,goal);return {tip,goal,track};
  });
  let state=initial.reach,first=true;
  const meter=hud(view,a,()=>pose({reach:state}));
  function draw(){
    for(const {goal} of markers)goal.quaternion.copy(camera.quaternion);
    renderer.render(world,camera);
  }
  function pose({reach:s}){
    state=s;
    const {positions:p,rotations:r}=s;
    const {finger,only,muscle:selected}=meter.focus;
    bones.visible=!only;
    for(const obj of bones.children){
      const id=obj.userData.id,k=3*id,i=9*id;
      obj.matrix.set(r[i],r[i+1],r[i+2],p[k],
        r[i+3],r[i+4],r[i+5],p[k+1],
        r[i+6],r[i+7],r[i+8],p[k+2],0,0,0,1);
      obj.matrixWorldNeedsUpdate=true;
    }
    const block=new T.Object3D(),palette=[];
    let count=0;
    a.tendons.forEach((j,channel)=>{
      const n=s.count[j],u=s.address[j],act=s.active[channel];
      const color=temperature(act);
      palette.push('#'+color.getHexString());
      const emphasized=selected===channel;
      if(emphasized)color.set('#ffed83');
      else if(selected!==-1)color.multiplyScalar(.55);
      for(let i=1;i<n;i++){
        const b=v(s.wrap,u+i-1),c=v(s.wrap,u+i),delta=c.clone().sub(b);
        const h=delta.length();
        if(h<1e-8)continue;
        const rad=(emphasized?.00245:.00086+.00061*Math.sqrt(Math.max(0,act)))*
          (i===1&&h>.03?1.4:1);
        block.position.lerpVectors(b,c,.5);
        block.quaternion.setFromUnitVectors(Y,delta.normalize());
        block.scale.set(rad,h+rad*.52,rad);
        block.updateMatrix();
        muscle.setMatrixAt(count,block.matrix);muscle.setColorAt(count,color);count++;
      }
    });
    muscle.count=count;
    muscle.instanceMatrix.needsUpdate=true;
    if(muscle.instanceColor)muscle.instanceColor.needsUpdate=true;
    markers.forEach(({tip,goal,track},i)=>{
      const alpha=finger<0||i===finger?1:.15;
      tip.material.opacity=alpha;track.material.opacity=alpha*.85;
      tip.position.copy(v(s.tips,i));goal.position.copy(v(s.goals,i));
      track.geometry.setFromPoints([tip.position,goal.position]);
      track.geometry.computeBoundingSphere();
      track.computeLineDistances();
      goal.scale.setScalar(i===finger?1.3:1);
    });
    meter.refresh(s,palette);
    if(!first)draw();
  }
  function home(){
    meter.clear();
    const s=initial.reach;
    const center=new T.Vector3();
    for(let i=0;i<5;i++)center.add(v(s.tips,i)).add(v(s.goals,i));
    center.multiplyScalar(.1);
    center.y+=.051;center.z-=.014;
    camera.up.set(0,0,1);
    control.target.copy(center);
    camera.position.copy(center).addScaledVector(new T.Vector3(.95,-.26,.32).normalize(),view.clientWidth<560?.755:.607);
    control.update();pose({reach:state});
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(w<1||h<1)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(first){first=false;home()}else draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  control.addEventListener('change',draw);
  pose(initial);resize();
  return {pose,home,destroy(){
    observer.disconnect();control.dispose();meter.destroy();
    world.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});muscle.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
