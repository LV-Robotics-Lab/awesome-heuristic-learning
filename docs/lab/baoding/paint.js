// Markings live in each sphere's local coordinates. Spin and orbit can differ.
import * as T from '../vendor/three.module.min.js';

function wood(light){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const g=c.getContext('2d');
  const dye=light?[214,135,60]:[130,53,29];
  const image=g.createImageData(512,256);
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const i=4*(x+y*512),a=x*Math.PI/256,b=(y-128)*Math.PI/256;
    const u=Math.cos(a)*Math.cos(b),v=Math.sin(a)*Math.cos(b),z=Math.sin(b);
    const grain=Math.hypot(.76*u+.154-.16*z,v+.1)+.019*Math.sin(6*z+u)+.009*Math.sin(25*u+z);
    const band=grain*52;
    const f=.98+.07*Math.sin(2*Math.PI*band)+.033*Math.sin(15*band)+.055*Math.sin(67*grain)+.046*Math.cos(31*grain);
    for(let k=0;k<3;k++)image.data[i+k]=dye[k]*f;
    image.data[i+3]=255;
  }
  g.putImageData(image,0,0);
  g.fillStyle=light?'#58290e':'#ecd89f';
  for(const y of [120,134])g.fillRect(0,y,512,2);
  for(let i=0;i<4;i++){
    g.beginPath();g.ellipse(64+128*i,128,4,4,0,0,Math.PI*2);g.fill();
  }
  g.fillRect(0,0,512,11);g.fillRect(0,245,512,11);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
export function paintPair(obj,o){
  const mat=obj.material;
  if(o.type===2){
    mat.map=wood(o.i===71);
    mat.color.set(0xffffff);mat.roughness=.36;mat.metalness=.03;
  }else{
    const pad=o.name.includes('silicone'),palm=o.body==='right_palm_link';
    mat.color.set(pad?0x414c5b:palm?0x737e89:0xd6dce1);
    mat.roughness=pad?.8:.34;mat.metalness=pad?.02:.33;
  }
  obj.receiveShadow=obj.castShadow=true;
}

export function illuminate(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const key=new T.DirectionalLight(0xfff3db,2.55);
  key.position.set(-.24,-.08,.63);
  key.target.position.set(0,.065,.16);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.15,right:.15,top:.15,bottom:-.15,near:.15,far:.78});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.00026;key.shadow.bias=-.00015;
  const rim=new T.DirectionalLight(0xc2e0ff,1.84);
  rim.position.set(.12,.21,.15);
  const soft=new T.DirectionalLight(0xfffcfa,.69);
  soft.position.set(.3,-.35,.32);
  scene.add(key,key.target,rim,soft,new T.HemisphereLight(0xfff8ed,0x92aac5,1.65));
}
