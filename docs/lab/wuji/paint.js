// Three.js display only. Match ImDipsy's display.py face normals, colors and
// markings. All dynamics use the untouched collision geometry in the MJB.
import * as T from '../vendor/three.module.min.js';

function canvasMap(w,h,paint){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function ball(amber){
  return canvasMap(512,256,(g,w,h)=>{
    g.fillStyle=amber?'#ff6415':'#059afa';g.fillRect(0,0,w,h);
    g.fillStyle='#fff8e8';
    // The white bands rotate with the body. Texture latitude is measured
    // from the equator, hence asin(z/r) for each source marking.
    const delta=Math.asin(.00256/.020)*h/Math.PI;
    const cap=Math.asin(.0034/.020)*h/Math.PI;
    for(const offset of [-delta,delta])g.fillRect(0,h/2+offset-1.7,w,3.4);
    g.fillRect(0,0,w,cap);g.fillRect(0,h-cap,w,cap);
  });
}

const colors=['#f44635','#ffc32b','#2278fc','#17d294','#a05bfa','#ff7021'];
const directions=[[0,0,1],[0,1,0],[1,0,0],[-1,0,0],[0,-1,0],[0,0,-1]];
const pips=[[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],
  [[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1],[0,0]],
  [[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]];

function die(obj){
  const basis=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)];
  directions.forEach((normal,i)=>{
    const map=canvasMap(256,256,(g,w)=>{
      const units=w/.0347;
      g.scale(units,units);
      g.fillStyle=colors[i];g.beginPath();g.roundRect(0,0,.0347,.0347,.00335);g.fill();
      g.fillStyle=i===1?'#141a29':'#f7fcff';
      const radius=[.0045,.0039,.0034][i]??.00286;
      for(const [x,y] of pips[i]){
        g.beginPath();g.arc(.01735+x*.00915,.01735-y*.00915,radius,0,2*Math.PI);g.fill();
      }
    });
    const mat=new T.MeshStandardMaterial({map,roughness:.46,metalness:.035,alphaTest:.45,side:T.DoubleSide});
    const face=new T.Mesh(new T.PlaneGeometry(.0347,.0347),mat);
    const axis=normal.findIndex(x=>x!==0);
    face.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
      basis[(axis+1)%3],basis[(axis+2)%3],basis[axis]));
    face.position.set(...normal).multiplyScalar(.0241);
    face.receiveShadow=true;obj.add(face);
  });
}

export function paintWuji(obj,o){
  obj.castShadow=obj.receiveShadow=true;
  const mat=obj.material;
  if(o.body==='die'){
    mat.color.set(0x171e2e);mat.roughness=.34;mat.metalness=.12;
    die(obj);
  }else if(o.type===2){
    mat.color.set(0xffffff);mat.map=ball(o.body==='amber');
    mat.metalness=.07;mat.roughness=.25;
  }else{
    const silver=o.color[0]>.35;
    mat.color.set(silver?0xb6c3d3:0x344257);
    mat.roughness=silver?.38:.62;mat.metalness=silver?.24:.08;
  }
}
export function wujiLighting(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const key=new T.DirectionalLight(0xfff6e9,2.45);
  key.position.set(-.24,-.28,.44);
  key.target.position.set(-.09,0,.02);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.17,right:.17,top:.17,bottom:-.17,near:.12,far:.93});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-.00013;key.shadow.normalBias=.00023;
  const rim=new T.DirectionalLight(0xcbe1ff,1.8);rim.position.set(.12,.31,.23);
  const fill=new T.DirectionalLight(0xc4d9ea,.72);fill.position.set(-.38,.08,.18);
  scene.add(key,key.target,rim,fill,new T.HemisphereLight(0xf0f6ff,0x727e98,1.14));
}
