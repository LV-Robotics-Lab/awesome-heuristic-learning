import * as T from '../vendor/three.module.min.js';

import {track,runnerMaterial} from './track.js?v=stride';

// These are visual materials. Only the source MJCF geoms interact with the solver.
export function paintLink(obj,{name,body,size:[r,h]},scene){
  const mat=obj.material;
  const add=(geometry,color,z=0)=>{
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.44,metalness:.22}));
    mesh.position.z=z;obj.add(mesh);
    return mesh;
  };
  if(scene==='humanoid'||scene==='stand')return runnerMaterial(obj,name,r,h,add);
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

export function poolSurface(key,scene,renderer){
  if(key==='humanoid'||key==='stand'||key==='cheetah')return track(scene,renderer);
  if(key==='reach')workSurface(scene,renderer);
  if(key==='swim')return water(scene);
}

// Hinge covers use the six exact joint anchors. They are display meshes only.
export function axles(scene){
  return Array.from({length:6},(_,i)=>{
    const joint=new T.Group();
    const radius=[.062,.051,.045][i%3];
    function cap(r,h,color){
      const drum=new T.Mesh(new T.CylinderGeometry(r,r,h,36),new T.MeshStandardMaterial({color,roughness:.38,metalness:.42}));
      drum.castShadow=drum.receiveShadow=true;joint.add(drum);
    }
    cap(radius,.099,0x273238);
    cap(radius*.72,.103,0xa6b3b4);
    cap(radius*.57,.107,0x353e43);
    cap(radius*.29,.109,i<3?0xf1f0e0:0xff783d);
    scene.add(joint);return joint;
  });
}
