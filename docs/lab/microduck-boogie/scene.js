import * as T from '../vendor/three.module.min.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {shape,shadow,texture} from '../microduck-repair/scene.js?v=boogiemesh1';

// Write the actual source onto the studio floor. Only the bytes read by the
// current Python slice light up. The plane and contact marks are visual only.
function score(source){
  const columns=18,rows=Math.ceil(source.length/columns),size=.036,S=60;
  const grid=texture(columns*S,rows*S,(g,w,h)=>{
    g.fillStyle='#e7eee9';g.fillRect(0,0,w,h);
    g.font='500 34px monospace';g.textAlign='center';g.textBaseline='middle';
    for(let i=0;i<rows*columns;i++){
      const x=i%columns*S,y=Math.floor(i/columns)*S;
      g.fillStyle='#f7faf5';g.fillRect(x+1,y+1,S-2,S-2);
      g.fillStyle='#abbfba';g.fillText(source[i]||'',x+S*.5,y+S*.5);
    }
  });
  const board=new T.Group();
  const plane=new T.Mesh(new T.PlaneGeometry(columns*size,rows*size),new T.MeshBasicMaterial({map:grid}));
  const rim=new T.Mesh(new T.PlaneGeometry(columns*size+.012,rows*size+.012),
    new T.MeshBasicMaterial({color:0x9bb9b3}));
  rim.position.z=-.00015;
  board.add(plane,rim);
  board.rotation.z=.88;
  const a=new T.MeshBasicMaterial({color:0xff7945,transparent:true,opacity:.46,depthWrite:false});
  const b=new T.MeshBasicMaterial({color:0x16a199,transparent:true,opacity:.6,depthWrite:false});
  const tile=new T.PlaneGeometry(size*.96,size*.96);
  const marks=Array.from({length:11},(_,j)=>{
    const mesh=new T.Mesh(tile,j?a:b);
    board.add(mesh);return mesh;
  });
  const [table,order]=[...source.matchAll(/b"([^"]+)"/g)].map(m=>m.index+2);
  function light(beat,col){
    marks.forEach((mark,j)=>{
      const at=j?table+(j-1)*5+col:order+beat;
      mark.visible=j?col>=0:beat>=0;
      mark.position.set((at%columns-columns/2+.5)*size,(rows/2-Math.floor(at/columns)-.5)*size,.0001);
    });
  }
  light(-1,-1);
  return {board,light,grid};
}

export function room(host,info,meshes){
  const {board,light,grid}=score(info.files['boogie.py'].trim());
  const duck=shape(info.worlds['scene.xml'],meshes);
  const scene=new T.Scene(),soft=shadow();
  scene.background=new T.Color('#c3d7d8');scene.fog=new T.Fog('#c3d7d8',.75,2.1);
  const ground=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshBasicMaterial({color:0xdce7e4}));
  ground.position.z=-.00032;
  scene.add(duck,board,ground,new T.HemisphereLight(0xffffff,0xc2dbe0,1.9));
  for(const [x,y,z,color,strength] of [[1,-.45,1.25,0xfff6e4,2.3],[-1,.35,.75,0xe2eaff,2.6]]){
    const fill=new T.DirectionalLight(color,strength);
    fill.position.set(x,y,z);scene.add(fill);
  }
  const marks=['trunk_base','left_foot','right_foot','mouth_tip'].map((name,i)=>{
    const size=[.28,.12,.12,.095][i];
    const disc=new T.Mesh(new T.PlaneGeometry(size,size*.77),
      new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false}));
    scene.add(disc);
    return [duck.getObjectByName(name),disc];
  });
  const gl=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  gl.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
  host.prepend(gl.domElement);
  const camera=new T.PerspectiveCamera(38,1,.005,10),follow=camera.clone();
  camera.up.set(0,0,1);follow.up.set(0,0,1);
  camera.position.set(.388,-.321,.183);
  const orbit=new OrbitControls(camera,gl.domElement);
  orbit.enablePan=false;orbit.maxPolarAngle=1.46;orbit.minDistance=.16;orbit.maxDistance=1.8;
  const focus=new T.Vector3(),xyz=new T.Vector3(),indices=[];
  let initialized=false;
  function configure(sceneName){
    const ids=info.worlds[sceneName].names.body;
    for(const [i,part] of duck.children.entries()){
      indices[i]=ids.indexOf(part.name);
      part.visible=indices[i]>=0;
    }
  }
  function draw(){
    if(!initialized||!host.clientHeight||!host.clientWidth)return;
    follow.aspect=host.clientWidth/host.clientHeight;
    // Keep the rolling head clear of the controls on a narrow stage.
    const compact=Math.min(1,Math.max(0,(540-host.clientWidth)/140));
    const target=xyz.copy(focus);
    target.z+=compact*.009;
    follow.position.copy(camera.position).sub(orbit.target)
      .multiplyScalar(Math.max(1+.18*compact,.84/follow.aspect)).add(target);
    follow.lookAt(target);follow.updateProjectionMatrix();
    gl.render(scene,follow);
  }
  const resize=new ResizeObserver(()=>{
    if(!host.clientWidth||!host.clientHeight)return;
    gl.setSize(host.clientWidth,host.clientHeight,false);draw();
  });
  resize.observe(host);orbit.addEventListener('change',draw);
  function paint(state,beat,col){
    duck.children.forEach((part,i)=>{
      if(indices[i]<0)return;
      part.position.fromArray(state.xyz,indices[i]*3);
      const at=indices[i]*4,q=state.rot;
      part.quaternion.set(q[at+1],q[at+2],q[at+3],q[at]).normalize();
    });
    duck.updateMatrixWorld(true);
    for(const [j,[pin,disc]] of marks.entries()){
      pin.getWorldPosition(xyz);
      disc.position.set(xyz.x,xyz.y,.00027);
      disc.material.opacity=j===0?.42:Math.max(.025,.84-.75*Math.min(1,Math.max(0,xyz.z)/.04));
    }
    light(beat,col);
    focus.set(state.xyz[3]+.013,state.xyz[4],Math.max(.070,.083+.41*state.xyz[5]));
    initialized=true;draw();
  }
  function center(){camera.position.set(.388,-.321,.183);orbit.update();draw()}
  function close(){
    resize.disconnect();orbit.removeEventListener('change',draw);orbit.dispose();
    const objs=new Set([soft,grid]);
    scene.traverse(o=>{if(o.geometry)objs.add(o.geometry);if(o.material)objs.add(o.material)});
    for(const o of objs)o.dispose();
    gl.dispose();gl.forceContextLoss();gl.domElement.remove();
  }
  return {paint,configure,close,center};
}
