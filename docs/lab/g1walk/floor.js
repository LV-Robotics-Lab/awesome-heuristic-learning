import * as T from '../vendor/three.module.min.js';

// One large square is one metre. Re-centre the plane on whole cells so the
// texture remains fixed to the floor as the camera follows a long walk.
export function floor(scene,renderer){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#35423f';g.fillRect(0,0,512,512);
  for(const d of [0,128,256,384]){
    g.fillStyle=d?'#3e4948':'#657370';
    g.fillRect(d,0,2,512);g.fillRect(0,d,512,2);
  }
  g.fillStyle='#8c9995';
  for(const x of [0,508])for(const y of [0,508])g.fillRect(x,y,4,4);
  const grid=new T.CanvasTexture(c);
  grid.colorSpace=T.SRGBColorSpace;grid.wrapS=grid.wrapT=T.RepeatWrapping;
  grid.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());grid.repeat.set(44,44);
  const plane=new T.Mesh(new T.PlaneGeometry(44,44),new T.MeshStandardMaterial({map:grid,roughness:.86}));
  plane.receiveShadow=true;
  scene.fog=new T.FogExp2(0x171c1c,.14);
  scene.background=new T.Color(0x171c1c);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const light=new T.DirectionalLight(0xfff4e7,2.36);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-1.4,right:1.4,top:1.4,bottom:-1.4,near:.1,far:8});
  light.shadow.camera.updateProjectionMatrix();light.shadow.mapSize.set(1024,1024);
  light.shadow.bias=-.00018;light.shadow.normalBias=.003;
  const rim=new T.DirectionalLight(0xbadfff,2.08);
  rim.position.set(-2,1,1.4);
  scene.add(plane,light,light.target,rim,new T.HemisphereLight(0xf4f6ff,0xb6c3c7,1.54));
  const trail=new T.InstancedMesh(new T.CircleGeometry(.017,14),new T.MeshBasicMaterial({color:0xff8d54}),120);
  trail.count=0;trail.frustumCulled=false;scene.add(trail);
  const point=new T.Matrix4();
  let lastX,lastY,head=0;
  return ([x,y],reset)=>{
    plane.position.set(Math.round(x),Math.round(y),-.001);
    light.position.set(x+.8,y-1.6,3.4);light.target.position.set(x,y,.42);
    if(reset){trail.count=head=0}
    if(!trail.count||Math.hypot(x-lastX,y-lastY)>.082){
      trail.setMatrixAt(head,point.makeTranslation(x,y,.001));
      head=(head+1)%120;trail.count=Math.min(120,trail.count+1);
      trail.instanceMatrix.needsUpdate=true;
      lastX=x;lastY=y;
    }
  };
}
