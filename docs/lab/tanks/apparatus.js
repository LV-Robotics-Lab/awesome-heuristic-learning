import * as T from '../vendor/three.module.min.js';

// Both visible levels use the same *sensor* scale. Nothing in the dataset
// gives the true upper level or calibrates a voltage in litres.
export function apparatus(host){
  const renderer=new T.WebGLRenderer({alpha:true, antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2.4));
  const world=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100);
  host.append(renderer.domElement);
  const items=[];
  const item=o=>(items.push(o),o);
  const material=(color,opt={})=>item(new T.MeshStandardMaterial({color,roughness:.48,metalness:.22,...opt}));
  const solid=color=>item(new T.MeshBasicMaterial({color}));
  const steel=material(0xadc1c6,{metalness:.57});
  const zinc=material(0x67878f);
  const base=material(0x273741);
  const ink=material(0x192830);
  const brite=solid(0xeff9f7);
  const orange=solid(0xff6534);
  const teal=material(0x40aea9);
  const glass=material(0xbcfaff,{transparent:true,opacity:.14,roughness:.19,depthWrite:false});
  const liquid=material(0x249cba,{roughness:.21,metalness:.05});
  const surface=material(0x51b3c1,{roughness:.12,metalness:.03});
  const hose=material(0x68c9cc);
  const glint=material(0xe4ffff,{transparent:true,opacity:.44,depthWrite:false});
  function mesh(parent,g,m,x,y,z){
    const b=new T.Mesh(item(g),m);b.position.set(x,y,z);parent.add(b);
    return b;
  }
  const box=(parent,x,y,z,w,h,d,m)=>mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z);
  const cylinder=(parent,x,y,z,r,h,m,axis='y',r1=r)=>{
    const b=mesh(parent,new T.CylinderGeometry(r1,r,h,56),m,x,y,z);
    if(axis==='z')b.rotation.x=Math.PI/2;
    if(axis==='x')b.rotation.z=Math.PI/2;
    return b;
  };
  const ring=(parent,x,y,z,r,m,d=.022)=>{
    const b=mesh(parent,new T.TorusGeometry(r,d,10,80),m,x,y,z);
    b.rotation.x=-Math.PI/2;return b;
  };
  function pipe(points,r,m){
    const coords=points.map(v=>new T.Vector3(...v));
    const path=new T.CatmullRomCurve3(coords,false,'centripetal');
    return mesh(world,new T.TubeGeometry(path,70,r,12),m,0,0,0);
  }
  function label(x,y,z,text,height){
    const canvas=document.createElement('canvas');canvas.width=176;canvas.height=88;
    const ctx=canvas.getContext('2d');
    ctx.font='600 62px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#eaf8f4';ctx.fillText(text,88,45);
    const map=item(new T.CanvasTexture(canvas));map.colorSpace=T.SRGBColorSpace;
    const mat=item(new T.SpriteMaterial({map,depthTest:false,depthWrite:false}));
    const s=new T.Sprite(mat);s.position.set(x,y,z);s.scale.set(2*height,height,1);s.renderOrder=5;
    world.add(s);
  }
  world.add(new T.HemisphereLight(0xe6ffff,0xb5b4ac,1.76));
  for(const [color,x,y,z,w] of [[0xfff6e8,6,8,4,2.8],[0x87faff,-3,4,-3,2.1],[0xb4d2f8,-4,2,3,.92]]){
    const l=new T.DirectionalLight(color,w);l.position.set(x,y,z);world.add(l);
  }
  // Collecting sump, posts, retaining bands and rubber feet.
  for(const x of [-2.13,2.13]){
    for(const z of [-.73,.73])cylinder(world,x,.015,z,.17,.13,ink);
    box(world,x,2.43,-.81,.115,4.63,.13,zinc);
  }
  box(world,0,.125,0,4.96,.16,2.01,base);
  box(world,0,.345,0,4.78,.32,1.85,zinc);
  box(world,0,.477,0,4.87,.108,1.94,steel);
  box(world,0,.534,0,4.59,.026,1.67,ink);
  box(world,0,.551,0,4.4,.012,1.53,liquid);
  box(world,0,4.516,-.83,4.33,.12,.18,base);
  // Driven impeller on the left. Phase is illustrative, derived from the
  // voltage history. It does not estimate RPM or the flow rate.
  const pump=new T.Group();pump.position.set(-1.32,1.48,.32);world.add(pump);
  box(pump,0,-.67,-.22,1.18,.13,.8,base);
  cylinder(pump,0,0,-.24,.59,.92,teal,'z');
  for(let a=0;a<12;a++){
    const angle=a*Math.PI/6;
    box(pump,.59*Math.cos(angle),.59*Math.sin(angle),-.24,.1,.066,.8,base).rotation.z=angle;
  }
  cylinder(pump,0,0,.238,.67,.16,steel,'z');
  cylinder(pump,0,0,.33,.56,.04,ink,'z');
  const rotor=new T.Group();pump.add(rotor);
  for(let n=0;n<6;n++){
    const a=Math.PI*n/3;
    cylinder(pump,.618*Math.cos(a),.618*Math.sin(a),.333,.03,.04,base,'z');
    const fin=box(rotor,.285*Math.cos(a),.285*Math.sin(a),.369,.35,.125,.06,teal);
    fin.rotation.z=a+.43;
  }
  cylinder(pump,0,0,.406,.126,.065,steel,'z');
  cylinder(pump,0,0,.448,.062,.028,ink,'z');
  pipe([[-1.32,.54,.21],[-1.32,1,.21]],.113,zinc);
  pipe([[-1.83,1.48,.19],[-2.21,1.49,.19],[-2.46,1.72,.19],[-2.46,2,.19],
    [-2.46,4.91,.19],[-2.426,5.17,.19],[-2.24,5.33,.19],[-2.01,5.34,.19],
    [-1.13,5.34,.19],[-.93,5.29,.19],[-.86,5.12,.19],[-.86,4.79,.19]],.086,hose);
  for(const y of [2.12,3.85,4.73])cylinder(world,-2.46,y,.19,.122,.117,steel);
  // The first vessel is opaque since only the lower sensor was recorded.
  const top=new T.Group();world.add(top);top.position.set(-.86,4.09,0);
  cylinder(top,0,0,0,.848,1.4,zinc);
  for(const y of [-.73,.73]){
    cylinder(top,0,y,0,.897,.11,steel);
    ring(top,0,y*.89,0,.86,base,.034);
  }
  cylinder(top,0,.788,0,.756,.018,base);
  cylinder(top,0,.84,.19,.173,.126,steel);
  cylinder(top,0,-.837,0,.153,.19,steel);
  cylinder(top,0,-.973,0,.115,.128,base);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    cylinder(top,.85*Math.cos(a),0,.85*Math.sin(a),.022,1.27,steel);
  }
  pipe([[-.86,3.22,0],[-.86,3,0],[-.79,2.92,0],[-.59,2.91,0],[-.19,2.91,0],
    [-.095,2.89,0],[.076,2.79,0],[.21,2.78,0]],.087,steel);
  cylinder(world,-.416,2.91,0,.125,.163,base,'x');
  cylinder(world,-.42,3.03,0,.04,.16,zinc);
  box(world,-.42,3.13,0,.35,.055,.08,orange);
  // Transparent lower cylinder with the measured fill and predicted ring.
  const tank=new T.Group();tank.position.set(1.115,0,0);world.add(tank);
  cylinder(tank,0,.684,0,.123,.32,steel);
  for(const y of [.851,3.066]){
    cylinder(tank,0,y,0,1.017,.098,steel);
    ring(tank,0,y<1?y-.08:y+.073,0,.941,base,.031);
  }
  cylinder(tank,0,3.135,0,.897,.047,base);
  cylinder(tank,0,1.954,0,.965,2.188,glass).renderOrder=2;
  for(const a of [-1.37,1.37]){
    cylinder(tank,.966*Math.sin(a),1.943,.966*Math.cos(a),.024,2.17,steel);
  }
  for(const a of [-.79,-.72,1.164]){
    box(tank,.969*Math.sin(a),1.949,.969*Math.cos(a),a===-.79?.052:.016,2,.009,glint).rotation.y=a;
  }
  const level=v=>.919+.191*v;
  const fill=cylinder(tank,0,0,0,.934,1,liquid);
  const water=cylinder(tank,0,0,0,.94,.021,surface);
  const observed=ring(tank,0,0,0,.974,brite,.014);
  const estimate=ring(tank,0,0,0,.998,orange,.027);
  const arrow=cylinder(tank,1.106,0,.022,.108,.18,orange,'x',.006);
  const marker=cylinder(tank,-1.102,0,0,.101,.17,brite,'x',.006);
  marker.rotation.z=-Math.PI/2;
  for(let k=0;k<=20;k++){
    const major=k%10===0;
    box(tank,.354,level(k*.5),.951,major?.204:k%2?.065:.126,.014,.014,brite);
    if(major)label(1.115+.598,level(k*.5),.91,String(k/2),.29);
  }
  let w=0,h=0,focus;
  function update({u,measured,predicted,phase,zoom}){
    const width=host.clientWidth,height=host.clientHeight;
    if(!width||!height)return;
    if(w!==width||h!==height||focus!==zoom){
      w=width;h=height;focus=zoom;
      renderer.setSize(w,h,false);
      const range=Math.max(zoom?2.96:5.99,(zoom?3.02:5.68)*h/w);
      camera.top=range/2;camera.bottom=-range/2;camera.right=camera.top*w/h;camera.left=-camera.right;
      const target=zoom?[1.04,1.95,0]:[-.09,2.66,0];
      camera.position.set(target[0]+(zoom?.92:1.72),target[1]+(zoom?1.35:2.29),10);
      camera.lookAt(...target);camera.updateProjectionMatrix();
    }
    rotor.rotation.z=-phase;
    hose.color.set(0x82eddd).multiplyScalar(.28+u*.17);
    water.position.y=observed.position.y=marker.position.y=level(measured);
    fill.scale.y=water.position.y-.902;
    fill.position.y=(water.position.y+.902)/2;
    estimate.visible=arrow.visible=Number.isFinite(predicted);
    if(estimate.visible)estimate.position.y=arrow.position.y=level(predicted);
    renderer.render(world,camera);
  }
  return {update,destroy(){items.forEach(item=>item.dispose());renderer.dispose();renderer.forceContextLoss()}};
}
