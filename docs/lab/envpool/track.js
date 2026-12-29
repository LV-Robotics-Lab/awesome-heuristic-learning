import * as T from '../vendor/three.module.min.js';

// A fixed metre scale on the ground makes forward motion legible even while
// the camera follows the root. These meshes are never passed to MuJoCo.
export function track(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene.fog=new T.FogExp2(0x1a1d1c,.074);
  const key=new T.DirectionalLight(0xfff6e1,1.45);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-2.5,right:2.5,top:2.5,bottom:-2.5,near:.3,far:10});
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.004;key.shadow.bias=-.00015;
  scene.add(key,key.target);
  const mat=new T.MeshStandardMaterial({color:0x323939,roughness:.95});
  const floor=new T.Mesh(new T.PlaneGeometry(620,160),mat);
  floor.position.set(190,0,-.016);floor.receiveShadow=true;scene.add(floor);
  const cv=document.createElement('canvas');cv.width=2048;cv.height=1024;
  const c=cv.getContext('2d');
  c.fillStyle='#343e40';c.fillRect(0,0,2048,1024);
  c.fillStyle='#515859';c.fillRect(0,276,2048,472);
  c.fillStyle='#bbc7bf';
  for(const y of [266,751])c.fillRect(0,y,2048,7);
  for(let i=0;i<20;i++){
    const x=i*102.4;
    c.fillStyle=i%2?'#899390':'#c2ccc8';
    for(const side of [-1,1])c.fillRect(x,512+side*239,i%2?3:5,side*(i%2?20:46));
    if(i%2===0){c.fillStyle='#454e50';c.fillRect(x,284,2,455)}
  }
  for(const x of [0,1024]){
    c.fillStyle='#fa7640';c.fillRect(x,276,12,472);
    for(const y of [182,841]){
      c.beginPath();c.moveTo(x+52,y-23);c.lineTo(x+72,y-23);c.lineTo(x+96,y);
      c.lineTo(x+72,y+23);c.lineTo(x+52,y+23);c.lineTo(x+76,y);c.fill();
    }
  }
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.repeat.x=56;
  map.anisotropy=4;
  const lane=new T.Mesh(new T.PlaneGeometry(560,5),new T.MeshStandardMaterial({map,roughness:.93}));
  lane.position.set(190,0,-.0008);lane.receiveShadow=true;scene.add(lane);
  // Recycle signs outside the camera view, keeping every visible metre tick
  // stationary in world coordinates even on the long HalfCheetah course.
  const signs=[];
  for(let i=0;i<17;i++){
    const mark=document.createElement('canvas');mark.width=256;mark.height=96;
    const ctx=mark.getContext('2d');
    ctx.fillStyle='#d8e0d7';ctx.font='600 70px monospace';ctx.textBaseline='middle';ctx.textAlign='center';
    const map=new T.CanvasTexture(mark);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const pair=[-1,1].map(dir=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(.74,.2775),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
      mesh.position.set(0,dir*1.56,.0001);mesh.rotation.z=dir>0?Math.PI:0;
      scene.add(mesh);return mesh;
    });
    signs.push({ctx,map,pair});
  }
  let first;
  return ([x,y])=>{
    lane.position.x=floor.position.x=100*Math.round(x/100);
    const k=Math.floor(x/5)-8;
    if(first!==k){
      first=k;
      for(let n=k;n<k+signs.length;n++){
        const sign=signs[(n%signs.length+signs.length)%signs.length];
        if(sign.index===n)continue;
        sign.index=n;sign.ctx.clearRect(0,0,256,96);sign.ctx.fillText(n*5+' m',128,49);
        sign.map.needsUpdate=true;
        for(const m of sign.pair)m.position.x=n*5-.36;
      }
    }
    key.position.set(x+2,y-2,5);key.target.position.set(x,y,.83);
  };
}

export function runnerMaterial(obj,name,r,h,add){
  const body=/torso|waist|butt/.test(name),black=/foot|hand|lwaist/.test(name),hot=/right|torso/.test(name);
  obj.material.color.set(black?0x30383c:hot?0xff6b31:0xdee4df);
  obj.material.roughness=.43;obj.material.metalness=.22;
  obj.castShadow=obj.receiveShadow=true;
  if(name==='head'){
    const visor=add(new T.SphereGeometry(r*1.012,36,20,-.66,1.32,1.31,.47).rotateX(Math.PI/2),0x243137);
    visor.rotation.z=Math.PI;visor.material.metalness=.54;
  }else if(h&&!body){
    for(const side of [-1,1]){
      add(new T.CylinderGeometry(r*1.018,r*1.018,.017,32).rotateX(Math.PI/2),0x455158,side*(h-.016));
    }
  }else if(name.includes('foot')){
    add(new T.CylinderGeometry(r*1.012,r*1.012,.023,32).rotateX(Math.PI/2),hot?0xff6325:0xe2e8de);
  }
}
