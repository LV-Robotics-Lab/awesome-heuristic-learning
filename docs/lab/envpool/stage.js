import * as T from '../vendor/three.module.min.js';

import {track,runnerMaterial} from './track.js?v=gym11';

// These are visual materials. Only the source MJCF geoms interact with the solver.
export function paintLink(obj,{name,body,size:[r,h]},scene){
  const mat=obj.material;
  const add=(geometry,color,z=0)=>{
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.44,metalness:.22}));
    mesh.position.z=z;obj.add(mesh);
    return mesh;
  };
  if(scene==='humanoid'||scene==='stand')return runnerMaterial(obj,name,r,h,add);
  if(scene==='hopper'||scene==='walker'){
    const left=name.includes('left'),foot=name.startsWith('foot');
    mat.color.set(name==='torso_geom'?0x99b5b8:foot?(left?0xbd512b:0x29353c):left||scene==='hopper'?0xff7034:0xe4e8e5);
    mat.roughness=.37;mat.metalness=.25;obj.castShadow=obj.receiveShadow=true;
    for(const side of [-1,1]){
      const band=foot?0xf0e5ca:side===-1?0x394549:0x5a696e;
      add(new T.CylinderGeometry(r*1.02,r*1.02,foot?.015:.023,36).rotateX(Math.PI/2),band,side*(h-.04));
    }
    return;
  }
  if(scene==='pusher'){
    mat.roughness=.43;mat.metalness=.18;obj.castShadow=obj.receiveShadow=true;
    if(body==='goal'){
      mat.color.set(0x276762);mat.metalness=0;obj.castShadow=false;
      for(const [radius,tube] of [[r-.003,.003],[.05,.0016]]){
        const ring=add(new T.TorusGeometry(radius,tube,12,72),0x75f7d6,.0015);
        ring.material.emissive.set(0x358e83);
      }
      for(const a of [0,Math.PI/2])add(new T.BoxGeometry(.032,.003,.001),0xb1ffed,.002).rotation.z=a;
    }else if(body==='object'){
      mat.color.set(0xff6723);
      add(new T.TorusGeometry(r-.01,.002,12,64),0xffdfae,h+.0005);
      add(new T.CylinderGeometry(r*1.002,r*1.002,.008,56).rotateX(Math.PI/2),0x913d23,-h+.008);
    }else{
      const fork=body==='r_wrist_roll_link'||name.startsWith('tip_arm');
      mat.color.set(fork?0xf4c45c:({sp:0x829297,sl:0x404e58,ef:0x45545f,fr:0x465258,uar:0x465258,e1p:0x1e272c,e2p:0x1e272c})[name]||0xd4dedb);
      if(['ua','fa','sp'].includes(name))for(const sign of [-1,1]){
        add(new T.CylinderGeometry(r*1.015,r*1.015,.02,40).rotateX(Math.PI/2),0x34434c,sign*(h-.041));
      }
    }
    return;
  }
  if(scene==='cheetah'){
    const fore=name.startsWith('f'),foot=name.endsWith('foot');
    mat.color.set(foot?0x303c40:fore||name==='head'?0xff6929:0xe6ece9);
    mat.roughness=.38;mat.metalness=.24;obj.castShadow=obj.receiveShadow=true;
    // Collisions and link positions use the original eight capsules.
    if(name==='torso'||name==='head'){
      for(const sign of [-1,1])add(new T.CylinderGeometry(1.03*r,1.03*r,.023,32).rotateX(Math.PI/2),0x263135,sign*(h-.04));
    }else{
      add(new T.CylinderGeometry(1.025*r,1.025*r,.027,32).rotateX(Math.PI/2),foot?0xff7f4f:0x3b464c,-h+.045);
    }
    return;
  }
  if(scene==='reach'){
    mat.color.set(({link0:0xe0e4df,link1:0xf0743d,root:0xa1adba,fingertip:0x4cdfd1,target:0xff6925})[name]||0x444d53);
    mat.roughness=.48;
    if(name==='fingertip'||name==='target'){
      mat.emissive.copy(mat.color);mat.emissiveIntensity=.16;
    }
    if(name==='target'){
      add(new T.TorusGeometry(.019,.00145,12,64),0xff7033,-.008);
      return;
    }
    if(name==='root')add(new T.CylinderGeometry(.006,.006,.004,32).rotateX(Math.PI/2),0x32373a,.011);
    if(name==='link0')add(new T.SphereGeometry(.012,32,16),0x849197,-h);
    obj.castShadow=true;
  }else if(scene==='swim'){
    mat.color.set(({torso:0xff6c28,mid:0xf2f5ea,back:0x95d9cc})[body]||0xf2f5ea);
    mat.roughness=.34;
    for(const side of [-1,1]){
      add(new T.CylinderGeometry(r*1.01,r*1.01,.037,32).rotateX(Math.PI/2),0x32404b,(h-.04)*side);
    }
    if(body!=='torso')add(new T.SphereGeometry(r*1.025,32,20),0x56636c,h);
  }else{
    mat.color.set(({rail:0xbcc5c8,cart:0xe4e5de,cpole:0xff6226,cpole2:0x88c7be})[name]||0xc2c7c9);
    if(name==='cpole')add(new T.SphereGeometry(.063,32,20),scene==='pole'?0x89d4c7:0xf7e4ca,-h);
    if(name==='cart')add(new T.CylinderGeometry(.053,.053,.211,48).rotateX(Math.PI/2),0x4f585e).rotation.x=Math.PI/2;
  }
}

function workSurface(scene,renderer){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const key=new T.DirectionalLight(0xfffcf1,1.3);key.position.set(-.2,-.52,.85);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-.44,right:.44,top:.44,bottom:-.44,near:.04,far:1.6});
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-.0001;key.shadow.normalBias=.0003;scene.add(key);
  const surface=new T.Mesh(new T.BoxGeometry(.612,.612,.015),new T.MeshStandardMaterial({color:0x242a2a,roughness:.85}));
  surface.receiveShadow=true;surface.position.z=-.0076;scene.add(surface);
  const points=[];
  for(let x=-5;x<=5;x++)for(let y=-5;y<=5;y++)points.push(new T.Vector3(x*.05,y*.05,0));
  scene.add(new T.Points(new T.BufferGeometry().setFromPoints(points),new T.PointsMaterial({color:0x52615f,size:.003})));
}

function water(scene){
  // A fixed tile pattern gives a moving camera a metric reference. There is
  // no artificial scrolling or wave clock. The only motion is from MuJoCo.
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`varying vec2 p;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        p=world.xy;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`varying vec2 p;
      float stripe(float u,float w){
        float a=max(fwidth(u),.001);
        return 1.-smoothstep(w-a*.55,w+a*.55,abs(u));
      }
      void main(){
        vec2 g=p+.014*vec2(sin(6.*p.y+cos(p.x*3.)),sin(5.*p.x+cos(p.y*2.)));
        vec2 til=fract(g*2.+.5)-.5;
        vec3 rgb=mix(vec3(.009,.056,.078),vec3(.015,.149,.16),.5+.5*cos(g.y*.81));
        float l=max(stripe(til.x,.006),stripe(til.y,.006));
        float zone=abs(abs(g.y)-1.6);
        float mark=stripe(zone,.038)+stripe(zone-.078,.006);
        float tick=stripe(fract(g.x+.5)-.5,.035)*stripe(zone,.17);
        float start=stripe(g.x,.028)*stripe(g.y,1.54);
        rgb+=vec3(.015,.036,.052)*l;
        rgb+=vec3(.04,.106,.095)*mark+vec3(.12,.19,.16)*tick;
        rgb=mix(rgb,vec3(.82,.33,.12),start*.57);
        float glint=sin(4.1*g.x+sin(3.3*g.y))+sin(5.3*g.y+.8*cos(g.x*3.7))+cos(4.5*g.y-3.8*g.x);
        rgb+=vec3(.016,.04,.05)*smoothstep(1.95,2.84,glint);
        float faraway=smoothstep(6.,23.,length(p-cameraPosition.xy));
        gl_FragColor=vec4(mix(rgb,vec3(.011,.017,.016),faraway),1.);
        #include <colorspace_fragment>
      }`
  });
  const plane=new T.Mesh(new T.PlaneGeometry(160,130),mat);
  plane.position.set(42,0,-.108);scene.add(plane);
  return xy=>{plane.position.set(xy[0],xy[1],-.108)};
}

// The benchmark uses a plane at z = -0.325 m. Marks are 10 cm apart.
function bench(scene,renderer){
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const light=new T.DirectionalLight(0xfff7e6,1.7);
  light.position.set(-.55,-1.26,1.72);light.target.position.set(.3,-.27,-.325);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-.95,right:.95,top:.95,bottom:-.95,near:.1,far:4});
  light.shadow.camera.updateProjectionMatrix();light.shadow.mapSize.set(1024,1024);
  light.shadow.normalBias=.001;light.shadow.bias=-.00013;
  scene.add(light,light.target);
  const cv=document.createElement('canvas');cv.width=cv.height=1024;
  const g=cv.getContext('2d');
  g.fillStyle='#364248';g.fillRect(0,0,1024,1024);
  for(let x=0;x<1024;x+=128)for(let y=0;y<1024;y+=128){
    g.fillStyle='#45545a';g.fillRect(x,0,1,1024);g.fillRect(0,y,1024,1);
    g.fillStyle='#6c797b';g.fillRect(x-5,y-1,11,3);g.fillRect(x-1,y-5,3,11);
  }
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(5,5);map.anisotropy=4;
  const table=new T.Mesh(new T.PlaneGeometry(4,4),new T.MeshStandardMaterial({map,roughness:.8}));
  table.position.set(0,0,-.325);table.receiveShadow=true;scene.add(table);
}

export function poolSurface(key,scene,renderer){
  if(key==='pusher')bench(scene,renderer);
  if(key==='humanoid'||key==='stand'||key==='cheetah'||key==='hopper'||key==='walker')return track(scene,renderer);
  if(key==='reach')workSurface(scene,renderer);
  if(key==='swim')return water(scene);
}

// Hinge covers follow the original joint anchors and have no collision bodies.
export function axles(scene,key){
  return Array.from({length:key==='hopper'?3:6},(_,i)=>{
    const joint=new T.Group();
    const radius=(key==='cheetah'?[.062,.051,.045]:[.066,.055,.049])[i%3];
    function cap(r,h,color){
      const drum=new T.Mesh(new T.CylinderGeometry(r,r,h*(key==='cheetah'?1:1.21),36),new T.MeshStandardMaterial({color,roughness:.38,metalness:.42}));
      drum.castShadow=drum.receiveShadow=true;joint.add(drum);
    }
    cap(radius,.099,0x273238);
    cap(radius*.72,.103,0xa6b3b4);
    cap(radius*.57,.107,0x353e43);
    cap(radius*.29,.109,i<3?0xf1f0e0:0xff783d);
    scene.add(joint);return joint;
  });
}
