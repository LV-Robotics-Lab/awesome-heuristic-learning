// Draw just the input and the requested approach. No dynamics in this fixture.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
export function studio(view,id,initial){
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const canvas=renderer.domElement;
  canvas.className='robot-view';view.replaceChildren(canvas);
  const camera=new T.OrthographicCamera(-1,1,1,-1,2,3000);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minZoom=.5;controls.maxZoom=8;
  controls.maxPolarAngle=1.5;
  const task=initial.probe.task;
  const fit={marker:366,letters:332,push:332,bud:240,cube:196}[task];
  const section=new T.Group(),marker=new T.Group(),prior=new T.Group();
  scene.add(section,marker,prior);
  const colors=[0x548dfa,0x40b497,0xeb6551,0xeca932];
  function dispose(o){
    o.traverse(ch=>{ch.geometry?.dispose();ch.material?.dispose()});
    o.clear();
  }
  const box=(parent,size,pos,color,opacity=1)=>{
    const m=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color,transparent:opacity<1,opacity,roughness:.72}));
    m.position.set(...pos);parent.add(m);return m;
  };
  function ring(parent,inner,outer,color){
    const m=new T.Mesh(new T.RingGeometry(inner,outer,72),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    parent.add(m);return m;
  }
  box(scene,[460,335,12],[0,0,-9],0x314045);
  const light=new T.DirectionalLight(0xfffbf2,2.22);
  light.position.set(-150,-310,520);scene.add(light,new T.HemisphereLight(0xf1f8ff,0x8297a4,1.7));
  function aim(holder,color,gripper){
    ring(holder,9,10.5,color);
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2;
      const m=box(holder,[9,1.4,1],[11*Math.cos(a),11*Math.sin(a),1],color);
      m.rotation.z=a;
    }
    if(gripper){
      for(const sign of [-1,1]){
        box(holder,[6,10,32],[19*sign,0,30],0xd6dedb);
        box(holder,[4,11,15],[16*sign,0,16],0x334454);
      }
      box(holder,[47,13,9],[0,0,50],0x859ba6);
      box(holder,[26,20,19],[0,0,64],0x29333b);
      box(holder,[11,6,5],[0,-10,64],0xff7139);
    }
    holder.visible=false;
  }
  aim(marker,0xff7031,true);aim(prior,0xffde8b,false);
  function samples(tiles){
    dispose(section);
    for(const [i,[x,y,w,d,h,color,moves]] of tiles.entries()){
      const ink=moves?colors[i%4]:color===28?0xffd282:0xbacaca;
      const shape=box(section,[2*w+1,2*d+1,h+2.5],[x,y,(h-2.5)/2],ink,moves?.69:.24);
      shape.material.depthWrite=false;
      const points=[];
      for(let u=-w;u<=w;u++)for(let v=-d;v<=d;v++)points.push(u+x,v+y,h);
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));
      section.add(new T.Points(g,new T.PointsMaterial({size:1.24,color:ink,sizeAttenuation:false})));
    }
  }
  // The input grid uses millimetres. Endpoints and gripper icon share its XY
  // coordinates. Icon height is lifted above the sampled surface for clarity.
  let prev='';
  function pose({probe:v}){
    const tiles=v.cloud?.tiles||[],key=JSON.stringify(tiles);
    if(key!==prev){samples(tiles);prev=key}
    const z=Math.max(0,...tiles.filter(a=>a[6]).map(a=>a[4]))+2;
    marker.visible=!!v.xy;
    if(v.xy){
      marker.position.set(...v.xy,z);
      marker.rotation.z=(v.yaw||0)-Math.PI/2;
    }
    prior.visible=v.pass===1&&!!v.points[0];
    if(prior.visible)prior.position.set(...v.points[0],z-1);
    render();
  }
  function render(){renderer.render(scene,camera)}
  function home(){
    camera.position.set(26,-420,task==='marker'?1250:950);
    controls.target.set(0,-6,task==='marker'?56:16);
    camera.zoom=1;controls.update();render();
  }
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    const ratio=w/h,span=Math.max(fit/2,(task==='cube'?120:210)/ratio);
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    Object.assign(camera,{left:-span*ratio,right:span*ratio,top:span,bottom:-span});
    camera.updateProjectionMatrix();render();
  }
  controls.addEventListener('change',render);
  const ro=new ResizeObserver(resize);
  ro.observe(view);home();resize();pose(initial);
  return {pose,home,destroy(){
    ro.disconnect();controls.dispose();dispose(scene);renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
