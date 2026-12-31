// Viewer-only lighting and touch colours. Meshes and markings come from MJCF.
import * as T from '../vendor/three.module.min.js';

export function paintCyber(obj,o){
  const mat=obj.material;
  obj.castShadow=obj.receiveShadow=true;
  if(o.type===7){
    const finger=o.body.match(/right_finger(\d)_link(\d)$/);
    const shell=o.color[0]>.8;
    mat.color.set(shell?0xd8e4e4:0x616e77);
    mat.metalness=shell?.28:.47;mat.roughness=shell?.36:.48;
    if(finger)obj.userData.segment={finger:+finger[1],joint:+finger[2]};
    else if(o.body==='right_palm_link')obj.userData.segment={finger:0,joint:0};
  }else{
    mat.color.setRGB(o.color[0],o.color[1],o.color[2],T.SRGBColorSpace);
    mat.metalness=.05;mat.roughness=.49;
    if(o.name==='piece_mark'||o.name==='piece_band'){
      obj.castShadow=false;mat.polygonOffset=true;mat.polygonOffsetFactor=-.5;mat.polygonOffsetUnits=-1;
    }
  }
}
export function cyberLighting(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const lamp=new T.DirectionalLight(0xfff3dd,2.0);
  lamp.target.position.set(.06,0,.2);
  lamp.castShadow=true;lamp.position.set(.32,-.3,.6);
  lamp.shadow.mapSize.set(1024,1024);
  Object.assign(lamp.shadow.camera,{left:-.19,right:.19,top:.18,bottom:-.18,near:.10,far:1.2});
  lamp.shadow.camera.updateProjectionMatrix();lamp.shadow.bias=-.00014;lamp.shadow.normalBias=.00029;
  const fill=new T.DirectionalLight(0xd7ebff,1.4);fill.position.set(.5,.7,.22);
  const rim=new T.DirectionalLight(0x97c7d9,.9);rim.position.set(-.5,.14,.44);
  scene.add(lamp,lamp.target,fill,rim,new T.HemisphereLight(0xe5f1fe,0xb5c6c1,1.37));
}
export function cyberTouch(objects,view,render){
  const select=view.parentNode.querySelector('.cy-joint');
  const links=objects.map(([,o])=>o).filter(o=>o.userData.segment);
  let bits=0;
  function update(){
    const selected=Number(select.value);
    for(const o of links){
      const {finger:f,joint:k}=o.userData.segment;
      const index=f===1?k-1:4*(f-1)+k;
      const focus=f>0&&index===selected;
      const touched=bits&(f===0?4:8<<f);
      o.material.emissive.set(focus?0x8a3f09:touched?0x075c48:0);
    }
  }
  select.addEventListener('change',()=>{update();render()});
  return frame=>{
    const s=frame.cyber;
    bits=s.sample===s.step?s.bits:0;
    update();
  };
}
