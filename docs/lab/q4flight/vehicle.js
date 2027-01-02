import * as T from '../vendor/three.module.min.js';

// Original procedural exterior. Only the six physical definitions come from
// the verified airframe / gate files. The rotor cylinders and body box can
// be shown independently of the decorative shell.
export function vehicle(spec){
  const body=new T.Group(),cage=new T.Group(),rotors=[],wheels=[];
  const [radius,half,hubY]=spec.disc;
  const [bodyX,bodyY,bodyZ]=spec.body;
  const solid=(color,roughness=.46,metalness=.13)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const matte=solid(0x172532),graphite=solid(0x354955),black=solid(0x10181e);
  const cream=solid(0xffead0),paint=solid(0xfc531a,.28,.16),silver=solid(0xc2dbdb,.27,.55);
  const copper=solid(0xbc632b,.24,.55),blue=solid(0x236e97,.22,.6);
  const neon=new T.MeshBasicMaterial({color:0x61fff2}),red=new T.MeshBasicMaterial({color:0xff344f});
  const box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(1,1,1,24);
  const item=(group,geo,mat,p,s)=>{
    const obj=new T.Mesh(geo,mat);
    obj.position.set(...p);obj.scale.set(...s);group.add(obj);
    return obj;
  };
  const block=(mat,p,s)=>item(body,box,mat,p,s);
  const can=(mat,p,r,h)=>item(body,cylinder,mat,p,[r,h,r]);
  function plate(mat,y,w,d,h,r,z=0){
    const s=new T.Shape(),x=w/2,t=d/2;
    s.moveTo(x-r,t);s.lineTo(-x+r,t);s.lineTo(-x,t-r);s.lineTo(-x,-t+r);
    s.lineTo(-x+r,-t);s.lineTo(x-r,-t);s.lineTo(x,-t+r);s.lineTo(x,t-r);s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:h,bevelThickness:.001,bevelSize:.001,bevelSegments:2});
    const part=item(body,g,mat,[0,y-h/2,z],[1,1,1]);part.rotation.x=-Math.PI/2;
  }
  plate(matte,-.007,.082,.176,.038,.012);
  plate(graphite,-.032,.070,.145,.012,.010);
  plate(paint,.014,.093,.163,.014,.018);
  plate(cream,.026,.073,.104,.011,.01,-.01);
  block(paint,[0,.0325,-.010],[.017,.002,.097]);
  for(const z of [-.068,.055]){
    block(matte,[0,.022,z],[.061,.006,.009]);
    for(const x of [-.024,-.012,0,.012,.024])block(silver,[x,.0255,z],[.005,.001,.007]);
  }
  for(const side of [-1,1]){
    block(black,[.043*side,-.006,0],[.004,.018,.108]);
    for(let j=-3;j<=3;j++)block(graphite,[.046*side,-.006,j*.013],[.004,.018,.004]);
    block(red,[.025*side,.002,-.089],[.021,.009,.003]);
    block(neon,[.038*side,.016,-.005],[.003,.013,.028]);
    for(const z of [-.067,.067]){
      can(black,[side*.027,-.039,z],.006,.014);
      can(silver,[side*.033,.022,z],.003,.002);
    }
  }
  for(const [m,z,r] of [[black,.091,.017],[silver,.098,.013],[blue,.102,.011],[matte,.105,.007]]){
    const lens=can(m,[0,-.006,z],r,.009);lens.rotation.x=Math.PI/2;
  }
  block(cream,[0,.001,-.090],[.019,.013,.003]);
  const blade=new T.Shape();
  blade.moveTo(.004,-.005);blade.bezierCurveTo(.025,-.009,.051,-.01,radius-.001,.003);
  blade.lineTo(radius-.002,.008);blade.bezierCurveTo(.052,.003,.048,.012,.008,.005);blade.closePath();
  const prop=new T.ExtrudeGeometry(blade,{depth:.0012,bevelEnabled:false,curveSegments:6});
  prop.rotateX(-Math.PI/2);
  const cover=new T.MeshBasicMaterial({color:0xd2ffff,opacity:.16,transparent:true,depthWrite:false,side:T.DoubleSide});
  const ring=new T.RingGeometry(radius-.002,radius,48);
  const shroud=new T.MeshBasicMaterial({color:0xfff6df,opacity:.58,transparent:true,depthWrite:false,side:T.DoubleSide});
  const shell=new T.LineBasicMaterial({color:0x55fff1,transparent:true,opacity:.98,depthTest:false});
  const glass=new T.MeshBasicMaterial({color:0x2ffff6,transparent:true,opacity:.125,depthWrite:false,side:T.DoubleSide});
  const ghost=(g,v)=>{
    const edges=new T.LineSegments(new T.EdgesGeometry(g,18),shell);edges.position.set(...v);edges.renderOrder=8;cage.add(edges);
    item(cage,g,glass,v,[1,1,1]).renderOrder=7;
  };
  ghost(new T.BoxGeometry(bodyX*2,bodyY*2,bodyZ*2),[0,0,0]);
  for(const {x,z} of spec.rotors){
    const boom=block(matte,[x/2,-.006,z/2],[.019,.018,Math.hypot(x,z)]);
    boom.rotation.y=Math.atan2(x,z);
    const cap=block(z>0?cream:paint,[x*.67,.004,z*.67],[.014,.003,.064]);cap.rotation.y=boom.rotation.y;
    can(black,[x,-.004,z],.021,.026);
    can(copper,[x,.011,z],.017,.013);can(graphite,[x,.019,z],.018,.007);
    can(silver,[x,.024,z],.009,.010);
    const hub=[x,hubY,z];
    const motor=new T.Group();motor.position.set(...hub);body.add(motor);rotors.push(motor);
    for(let j=0;j<3;j++){
      const vane=item(motor,prop,z<0?paint:cream,[0,0,0],[1,1,1]);
      vane.rotation.y=j*Math.PI*2/3;
    }
    can(black,hub,.010,.011);
    can(z>0?neon:cream,[x,hubY+.006,z],.005,.003);
    const outer=item(body,ring,shroud,hub,[1,1,1]);outer.rotation.x=-Math.PI/2;
    const disc=item(body,new T.CircleGeometry(radius,40),cover,hub,[1,1,1]);disc.rotation.x=-Math.PI/2;
    wheels.push(disc);
    ghost(new T.CylinderGeometry(radius,radius,2*half,48),hub);
  }
  // Batch stationary parts. All four propellers keep their own measured phase.
  const batches=new Map();
  for(const mesh of [...body.children]){
    if(!mesh.isMesh||mesh.material.transparent)continue;
    mesh.updateMatrix();
    const k=mesh.geometry.uuid+mesh.material.uuid;
    const batch=batches.get(k)||[];
    batch.push(mesh);batches.set(k,batch);
  }
  for(const group of batches.values()){
    if(group.length<2)continue;
    const ins=new T.InstancedMesh(group[0].geometry,group[0].material,group.length);
    group.forEach((m,i)=>{ins.setMatrixAt(i,m.matrix);body.remove(m)});body.add(ins);
  }
  // The amber trace cursor follows a real motor hub in body coordinates.
  // Its radius stays inside the disc and contributes no collision geometry.
  const cursor=new T.Mesh(new T.TorusGeometry(radius-.003,.0024,6,48),
    new T.MeshBasicMaterial({color:0xffc265,transparent:true,depthWrite:false,depthTest:false}));
  cursor.rotation.x=Math.PI/2;cursor.renderOrder=9;cursor.visible=false;
  body.add(cage,cursor);
  return {body,update(f,on,rotor=-1){
    body.position.fromArray(f.p);body.quaternion.fromArray(f.q);
    rotors.forEach((r,i)=>{r.rotation.y=f.phase[i];wheels[i].visible=Math.abs(f.speed[i])>50});
    cursor.visible=rotor>=0;
    if(cursor.visible)cursor.position.copy(rotors[rotor].position);
    cage.visible=on;
  }};
}
