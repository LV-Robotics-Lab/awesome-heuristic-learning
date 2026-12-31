// Interactive spectator camera. The controller's images never come from it.
import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';

function shape(s,meshes){
  const [a,b,h]=s.size;
  if(s.type===2)return new T.SphereGeometry(a,32,24);
  if(s.type===5)return new T.CylinderGeometry(a,a,2*h,48).rotateX(Math.PI/2);
  if(s.type===6)return new T.BoxGeometry(2*a,2*b,2*h);
  if(s.type===7){
    const {v,f}=meshes[s.mesh],g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(v,3));
    g.setIndex(new T.BufferAttribute(f,1));
    g.computeVertexNormals();return g;
  }
  throw Error('Unsupported Sawyer surface');
}

export function sawyerStage(view,initial){
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  const canvas=renderer.domElement;
  const {zh,task}=initial.camera;
  const t=(en,cn)=>zh?cn:en;
  canvas.className='robot-view';
  canvas.setAttribute('aria-label',t('Sawyer robot and Meta-World workbench','Sawyer 机械臂与 Meta-World 工作台'));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const rgb=initial.board,rgba=new Uint8Array(rgb.length/3*4);
  for(let i=0,j=0;i<rgb.length;){rgba[j++]=rgb[i++];rgba[j++]=rgb[i++];rgba[j++]=rgb[i++];rgba[j++]=255}
  const oak=new T.DataTexture(rgba,512,512,T.RGBAFormat);
  oak.colorSpace=T.SRGBColorSpace;oak.magFilter=T.LinearFilter;oak.minFilter=T.LinearMipmapLinearFilter;
  oak.generateMipmaps=true;oak.flipY=true;oak.needsUpdate=true;
  const parts=initial.shapes.map(s=>{
    const c=new T.Color().setRGB(...s.color.slice(0,3),T.SRGBColorSpace);
    const textured=s.wood&&s.type===6;
    if(s.wood&&!textured)c.set(0x624937);
    const material=new T.MeshStandardMaterial({
      color:c,roughness:s.wood?.76:s.site?.58:.47,metalness:s.wood||s.site?0:.08,
      map:textured?oak:null,transparent:s.color[3]<.99,opacity:s.color[3]
    });
    const obj=new T.Mesh(shape(s,initial.meshes),material);
    obj.receiveShadow=true;obj.castShadow=!s.site;obj.matrixAutoUpdate=false;
    scene.add(obj);
    return {...s,obj};
  });

  scene.add(new T.HemisphereLight(0xfffaf2,0xd8e7fd,1.47));
  const light=new T.DirectionalLight(0xfff4e5,2.44);
  light.position.set(1.25,1.18,2.4);light.target.position.set(0,.61,.08);
  light.castShadow=true;light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-.89,right:.89,top:.89,bottom:-.89,near:.25,far:4});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.00012;light.shadow.normalBias=.0012;light.shadow.radius=2;
  scene.add(light,light.target);
  const fill=new T.DirectionalLight(0xe1f3ff,1.06);
  fill.position.set(-1.2,-.9,1.15);scene.add(fill);

  const camera=new T.PerspectiveCamera(37,1,.008,14);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minDistance=.27;controls.maxDistance=3.7;
  const button=document.createElement('button');button.className='mw-view';button.type='button';
  view.replaceChildren(canvas,button);
  // View the opening of the shelf and the front of the rod slot. The
  // controller's fixed sensor cameras are independent of these presets.
  const close={
    Basketball:[[0,.595,.22],[1.051,.288,.63]],
    ShelfPlace:[[0,.692,.172],[.52,-1.045,.49]],
    StickPush:[[.12,.643,.138],[.5,-1.04,.68]],
    StickPull:[[.105,.635,.138],[.5,-1.04,.68]],
    BinPicking:[[.015,.68,.14],[.58,-.8,.82]],
    BoxClose:[[0,.666,.15],[.95,-.41,.77]],
    Assembly:[[.06,.655,.14],[1.08,.19,.68]]
  };
  const work=close[task]||[[0,.607,.18],[1.051,.288,.63]];
  const poses=[
    [...work,t('Work area','操作区')],
    [[0,.44,.23],[1.44,1.10,1.05],t('Full robot','全景')],
    [[0,.66,.12],[0,.002,1.36],t('Above','俯视')]
  ];
  let chosen=0,manual=false;
  function render(){renderer.render(scene,camera)}
  controls.addEventListener('change',render);
  controls.addEventListener('start',()=>{manual=true});
  function pose(frame){
    const {x,r,site,orientation}=frame.mw.pose;
    for(const s of parts){
      const p=s.site?site:x,R=s.site?orientation:r;
      const a=9*s.i,b=3*s.i;
      s.obj.matrix.set(R[a],R[a+1],R[a+2],p[b],R[a+3],R[a+4],R[a+5],p[b+1],
        R[a+6],R[a+7],R[a+8],p[b+2],0,0,0,1);
      s.obj.matrixWorldNeedsUpdate=true;
    }
    render();
  }
  function focusView(){
    const [centre,offset]=poses[chosen];
    manual=false;
    controls.target.fromArray(centre);
    camera.position.fromArray(offset).multiplyScalar(Math.max(1,(chosen===2?1.24:1.07)/camera.aspect)).add(controls.target);
    controls.update();
    const text=poses[(chosen+1)%poses.length][2];
    button.textContent=text;button.title=t('Switch view to ','切换视角至')+text;
    render();
  }
  button.onclick=()=>{chosen=(chosen+1)%poses.length;focusView()};
  function home(){chosen=0;focusView()}
  function resize(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!manual)focusView();else render();
  }
  const observer=new ResizeObserver(resize);observer.observe(view);
  resize();pose(initial);
  return {home,pose,destroy(){
    observer.disconnect();controls.dispose();
    for(const {obj} of parts){obj.geometry.dispose();obj.material.dispose()}
    oak.dispose();light.shadow.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();button.remove();
  }};
}
