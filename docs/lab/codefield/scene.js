import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {angleX,pose13,offset,extent} from './decode.js';

// Match the author's Raw emission display. Directional colour is computed at
// the vertices, then interpolated across the same triangles as in Cycles.
function paint(m){
  const uniforms={
    layer:{value:0},via:{value:new T.Vector3()},radius:{value:new T.Vector3()},
    factor:{value:null},coef:{value:0},
    size:{value:new T.Vector3(...m.N)}
  };
  const calc=m.tiny?`
    vec3 v=abs(position*40.+vec3(0.,47.04,20.11));
    vec3 f=1.+exp(abs(v-via)*1.8-radius*.9);
    return 1./(f.x*f.y*f.z);`:`
    vec3 v=(position+vec3(.656,1.168,.58))/vec3(1.312,2.352,1.62)*size;
    return coef*at(v.x,0,size.x)*at(v.y,1,size.y)*at(v.z,2,size.z)/8208.;`;
  const vertexShader=`
    attribute vec3 C;
    ${m.tiny?'':'attribute vec4 D0, D1;'}
    uniform vec3 via,radius,size;
    uniform float coef;
    uniform sampler2D factor;
    uniform int layer;
    varying vec3 vc,vp;
    float at(float v,int axis,float upper){
      int k=int(clamp(floor(v),0.,upper-1.));
      return mix(texelFetch(factor,ivec2(k,axis),0).r,
                 texelFetch(factor,ivec2(k+1,axis),0).r,v-float(k));
    }
    float effect(){${calc}}
    void main(){
      vec3 col=C;
      ${m.tiny?'':`
      vec3 t=normalize(cameraPosition);
      float x=t.x,y=t.y,z=t.z;
      float correction=dot(D0,vec4(x,y,z,2.*x*y))+dot(D1,vec4(2.*y*z,2.*x*z,x*x-y*y,z*z-.33));
      col=clamp(C+correction,0.,1.);`}
      if(layer==1){
        float delta=effect();
        float amount=min(1.,sqrt(3.2*abs(delta)));
        vec3 signal=delta>=0.?vec3(1.,.32,.09):vec3(.02,.56,.88);
        float grey=.25+.64*dot(col,vec3(.2126,.7152,.0722));
        col=mix(vec3(grey*.94,grey*.976,grey),signal,amount);
      }
      vp=(modelViewMatrix*vec4(position,1.)).xyz;
      vc=col;gl_Position=projectionMatrix*vec4(vp,1.);
    }`;
  const fragmentShader=`
    uniform int layer;
    varying vec3 vc,vp;
    void main(){
      vec3 c=vc;
      if(layer==2){
        vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));
        float lit=.38+.55*max(0.,dot(n,normalize(vec3(-.48,.64,.66))))+.09*n.z;
        c=vec3(.88,.93,.96)*lit;
      }
      gl_FragColor=vec4(c,1.);
    }`;
  let tex;
  if(!m.tiny){
    const width=Math.max(...m.N)+1;
    tex=new T.DataTexture(new Float32Array(width*3),width,3,T.RedFormat,T.FloatType);
    tex.needsUpdate=true;
    uniforms.factor.value=tex;
  }
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide});
  function select(term){
    if(m.tiny){
      uniforms.via.value.fromArray(m.p,term*3);
      uniforms.radius.value.fromArray(m.s,term*3);
    }else{
      uniforms.coef.value=m.H[7*term];
      const {data,width}=tex.image;
      for(let i=0;i<3;i++)for(let k=0;k<=m.N[i];k++){
        data[i*width+k]=m.curves[i].samples[k*m.rank+term];
      }
      tex.needsUpdate=true;
    }
  }
  return {material,select,layer(x){uniforms.layer.value=x},dispose(){material.dispose();tex?.dispose()}};
}

function pointer(pixelRatio){
  const buffer=new T.BufferGeometry();
  buffer.setAttribute('position',new T.BufferAttribute(new Float32Array(3),3));
  const paint=new T.ShaderMaterial({
    uniforms:{diameter:{value:17*pixelRatio}},
    vertexShader:`uniform float diameter;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z-=.00145*gl_Position.w;gl_PointSize=diameter;
      }`,
    fragmentShader:`void main(){
      float r=2.*distance(gl_PointCoord,vec2(.5));
      if(r>1.||(r>.23&&r<.49))discard;
      vec3 c=r>.85?vec3(.11,.14,.16):r>.66?vec3(1.):vec3(1.,.24,.04);
      gl_FragColor=vec4(c,1.);
    }`
  });
  const dot=new T.Points(buffer,paint);
  dot.frustumCulled=false;dot.renderOrder=2;
  return dot;
}

export function makeScene(canvas,signal,onChange){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:false});
  renderer.setClearColor(0xffffff);
  const px=Math.min(2,window.devicePixelRatio||1);
  renderer.setPixelRatio(px);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(angleX*180/Math.PI,1,.12,20);
  camera.up.set(0,0,1);camera.position.fromArray(pose13);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableDamping=false;
  controls.minDistance=1.45;controls.maxDistance=7.5;controls.zoomSpeed=.84;
  controls.update();controls.saveState();
  const ray=new T.Raycaster(),marker=pointer(px);
  marker.visible=false;scene.add(marker);
  let object,program,m,selected=0,pressed,scheduled=0,term=null,layer=0,changing=false;
  function render(){
    scheduled=0;
    if(!signal.aborted)renderer.render(scene,camera);
  }
  function draw(){if(!scheduled&&!signal.aborted)scheduled=requestAnimationFrame(render)}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=2*Math.atan(Math.tan(angleX*.5)/Math.min(1,camera.aspect))*180/Math.PI;
    camera.updateProjectionMatrix();draw();
  }
  const sizes=new ResizeObserver(resize);
  sizes.observe(canvas);resize();
  function sample(){
    const point=new T.Vector3().fromBufferAttribute(object.geometry.attributes.position,selected);
    return {id:selected,point:point.toArray(),direction:camera.position.clone().normalize().negate().toArray()};
  }
  function valid(p){
    return m.tiny||[0,1,2].every(i=>p.getComponent(i)>=-offset[i]&&p.getComponent(i)<=extent[i]-offset[i]);
  }
  function pick(x,y){
    camera.updateMatrixWorld();
    ray.setFromCamera({x,y},camera);
    const hit=ray.intersectObject(object,false)[0];
    if(!hit)return -1;
    const p=new T.Vector3(),f=hit.face;
    let best=-1,bestD=Infinity;
    for(const j of [f.a,f.b,f.c]){
      p.fromBufferAttribute(object.geometry.attributes.position,j);
      const d=p.distanceToSquared(hit.point);
      if(d<bestD&&valid(p)){bestD=d;best=j}
    }
    return best;
  }
  function mark(id){
    selected=id;
    const p=marker.geometry.attributes.position;
    p.copyAt(0,object.geometry.attributes.position,id);
    p.needsUpdate=true;marker.visible=true;
    draw();
  }
  function initial(){
    if(!object)return;
    let j=pick(0,0);
    if(j<0)j=pick(.12,-.19);
    if(j<0){
      const p=new T.Vector3(),pos=object.geometry.attributes.position;
      j=Math.floor(pos.count/2);
      while(j<pos.count&&!valid(p.fromBufferAttribute(pos,j)))j++;
      if(j===pos.count)j=0;
    }
    mark(j);
  }
  function clear(){
    if(object){
      scene.remove(object);object.geometry.dispose();program.dispose();
      object=program=m=null;
    }
    marker.visible=false;term=null;draw();
  }
  function setModel(data){
    clear();
    m=data.m;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(data.positions,3));
    const appearance=new T.InterleavedBuffer(data.colour,m.tiny?3:11);
    g.setAttribute('C',new T.InterleavedBufferAttribute(appearance,3,0));
    if(!m.tiny){
      g.setAttribute('D0',new T.InterleavedBufferAttribute(appearance,4,3));
      g.setAttribute('D1',new T.InterleavedBufferAttribute(appearance,4,7));
    }
    g.setIndex(new T.BufferAttribute(data.faces,1));
    program=paint(m);
    object=new T.Mesh(g,program.material);
    scene.add(object);
    program.select(0);program.layer(layer);
    initial();
  }
  function reset(home=false){
    changing=true;
    controls.reset();camera.position.fromArray(pose13);controls.target.set(0,0,0);controls.update();
    if(home)initial();
    changing=false;draw();
  }
  function cameraChange(){draw();if(object&&!changing)onChange('camera')}
  controls.addEventListener('change',cameraChange);
  canvas.addEventListener('pointerdown',e=>{
    pressed=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null;
  },{signal});
  canvas.addEventListener('pointercancel',()=>{pressed=null},{signal});
  canvas.addEventListener('pointerup',e=>{
    const start=pressed;pressed=null;
    if(!object||!start||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>4)return;
    const rect=canvas.getBoundingClientRect();
    const j=pick(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    if(j>=0){mark(j);onChange('point')}
  },{signal});
  canvas.addEventListener('keydown',e=>{
    if(!object)return;
    const x=Number(e.key==='ArrowLeft')-Number(e.key==='ArrowRight');
    const y=Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown');
    const z=Number(e.key==='-')-Number(['+','='].includes(e.key));
    if(!(x||y||z))return;
    e.preventDefault();
    const p=camera.position,dist=p.length(),az=Math.atan2(p.y,p.x)+x*.14;
    const el=Math.max(-1.53,Math.min(1.53,Math.asin(p.z/dist)+y*.14));
    p.set(Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el)).multiplyScalar(dist*(1+z*.12));
    controls.update();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(scheduled);sizes.disconnect();controls.dispose();clear();
    marker.geometry.dispose();marker.material.dispose();renderer.dispose();
  },{once:true});
  return {setModel,clear,reset,sample,resize,
    view(mode,index){
      const changed=index!=null&&term!==index;
      if(changed){program?.select(index);term=index}
      if(mode!==layer||(mode===1&&changed)){
        program?.layer(mode);layer=mode;draw();
      }
    },
    pose(){
      const p=camera.position,d=p.length(),degrees=180/Math.PI;
      return [Math.round(Math.atan2(p.y,p.x)*degrees),Math.round(Math.asin(p.z/d)*degrees)];
    }
  };
}
