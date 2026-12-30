import * as T from '../vendor/three.module.min.js';

const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const material=(color,m=.12,r=.52)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r});
function mesh(group,g,mat,x=0,y=0,z=0){
  const item=new T.Mesh(g,mat);
  item.position.set(x,y,z);group.add(item);
  return item;
}
function box(group,x,y,z,a,b,c,mat){
  return mesh(group,new T.BoxGeometry(a,b,c),mat,x,y,z);
}
function texture(w,h,paint){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  paint(el.getContext('2d'),w,h);
  const map=new T.CanvasTexture(el);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
function flooring(scene){
  const map=texture(1536,1536,(g,w,h)=>{
    g.fillStyle='#213741';g.fillRect(0,0,w,h);
    g.fillStyle='#1d333f';
    for(let x=0;x<16;x++)for(let y=0;y<16;y++)if((x+y)%2)g.fillRect(x*96,y*96,96,96);
    for(let i=0;i<=16;i++){
      const p=i*96;
      g.fillStyle=i%4?'#324851':'#435761';
      g.fillRect(p-1,0,2,h);g.fillRect(0,p-1,w,2);
    }
    g.fillStyle='#62808a';
    for(let x=0;x<=16;x+=2)for(let y=0;y<=16;y+=2){
      g.fillRect(x*96-7,y*96-1,14,2);g.fillRect(x*96-1,y*96-7,2,14);
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(7,7);
  mesh(scene,new T.PlaneGeometry(28,28),new T.MeshStandardMaterial({map,roughness:.84}),0,0,-.021);
  const stripe=material(0x7195a0),rim=material(0x142631);
  const light=new T.MeshBasicMaterial({color:0x508594});
  // A recessed perimeter marks the published 6 m square flight area.
  for(let j=0;j<4;j++){
    const wall=new T.Group();scene.add(wall);wall.rotation.z=Math.PI*j/2;
    box(wall,0,3,-.020,6,.018,.002,stripe);
    box(wall,0,3.25,.01,6.55,.15,.11,rim);
    box(wall,0,3.172,.026,5.9,.006,.012,light);
    for(let i=-3;i<=3;i++)box(wall,i,3.25,.07,.055,.17,.02,stripe);
  }
}
function shadowMap(){
  return texture(128,128,(g,w,h)=>{
    const radial=g.createRadialGradient(64,64,1,64,64,64);
    radial.addColorStop(0,'rgba(2,7,14,.9)');radial.addColorStop(.44,'rgba(2,9,14,.61)');
    radial.addColorStop(1,'rgba(4,9,13,0)');g.fillStyle=radial;g.fillRect(0,0,w,h);
  });
}
function shadow(scene,map,size,x,y){
  const s=mesh(scene,new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({
    map,transparent:true,opacity:.88,depthWrite:false}),x,y,-.019);
  return s;
}
function numberTexture(n){
  return texture(768,128,(g,w,h)=>{
    g.fillStyle='#7eac2d';g.fillRect(0,0,w,h);
    g.fillStyle='#faffee';
    for(const off of [16,w-176])for(let x=0;x<5;x++)for(let y=0;y<3;y++){
      if((x+y)%2===0)g.fillRect(off+32*x,16+32*y,32,32);
    }
    g.font='bold 110px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText(String(n),w*.5,69);
    for(let j=0;j<2;j++)for(const sign of [-1,1]){
      const mid=w/2+sign*(112+j*43);
      g.beginPath();g.moveTo(mid+sign*9,34);g.lineTo(mid-sign*10,64);g.lineTo(mid+sign*9,94);
      g.lineWidth=9;g.lineJoin='round';g.strokeStyle='#ecffd1';g.stroke();
    }
  });
}
// Marker artwork is drawn here. Openings, rails, stands, poles and all world
// transforms use the geometry and randomized poses of the LSY environment.
function marker(n){
  const root=new T.Group(),trim=material(0x91a7a9,.48,.34);
  const stand=material(0xb59473),paper=material(0x89b037,.04,.64),shadow=material(0x182e32);
  const border=new T.MeshBasicMaterial({color:0xb6dc47});
  const map=numberTexture(n),sign=new T.MeshBasicMaterial({map});
  box(root,0,0,-.86,.1,.1,1,stand);
  box(root,0,0,-.39,.106,.106,.032,shadow);
  for(const side of [-1,1]){
    box(root,0,0,side*.35,.02,.72,.02,trim);
    box(root,0,side*.35,0,.02,.02,.68,trim);
    box(root,0,side*.25,0,.005,.10,.4,paper);
    box(root,0,0,side*.25,.005,.6,.1,paper);
    box(root,0,side*.204,0,.008,.008,.4,border);
    box(root,0,0,side*.204,.008,.4,.008,border);
    for(const z of [-.26,.26]){
      const geo=new T.PlaneGeometry(.6,.1);
      const face=mesh(root,geo,sign,side*.003,0,z>.0?.25:-.25);
      face.rotation.order='ZXY';face.rotation.z=side*Math.PI/2;face.rotation.x=Math.PI/2;
    }
    for(const z of [-.31,.31]){
      box(root,0,side*.31,z,.01,.013,.08,shadow).rotation.x=-Math.sign(z)*side*Math.PI/4;
    }
    for(const z of [-.125,0,.125]){
      box(root,0,side*.25,z,.007,.071,.014,trim).rotation.x=side*.28;
    }
  }
  const mats=[trim,stand,paper,shadow,border,sign];
  return {root,fade:dim=>{
    for(const mat of mats){
      if(mat.transparent===dim)continue;
      mat.transparent=dim;mat.depthWrite=!dim;mat.opacity=dim?.19:1;mat.needsUpdate=true;
    }
  },active:now=>{border.color.setHex(now?0xffb878:0xb6dc47)}};
}
function pole(){
  const root=new T.Group();
  const cylinder=new T.CapsuleGeometry(.015,1.6,5,14).rotateX(Math.PI*.5);
  mesh(root,cylinder,material(0xd4b58f),0,0,-.8);
  const dark=material(0x253640),bright=material(0xf98653);
  for(const [z,h,mat] of [[-.05,.10,bright],[-.115,.024,dark],[-.16,.024,dark],[-1.47,.16,dark]]){
    const ring=new T.CylinderGeometry(.0155,.0155,h,14).rotateX(Math.PI*.5);
    mesh(root,ring,mat,0,0,z);
  }
  return root;
}
function track(length,color,opacity,depthTest){
  const geometry=new T.BufferGeometry();
  const attr=new T.BufferAttribute(new Float32Array(3*length),3);
  geometry.setAttribute('position',attr);
  const line=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity,depthTest,depthWrite:false}));
  line.frustumCulled=false;
  return line;
}
function ghost(){
  const points=[vector(0,-.2,-.2),vector(0,.2,-.2),vector(0,.2,.2),vector(0,-.2,.2),vector(0,-.2,-.2)];
  const g=new T.BufferGeometry().setFromPoints(points);
  const line=new T.Line(g,new T.LineDashedMaterial({color:0xff9960,dashSize:.035,gapSize:.019,
    transparent:true,opacity:.94,depthWrite:false}));
  line.computeLineDistances();
  return line;
}

export function circuit(scene,model){
  flooring(scene);
  const shade=shadowMap(),droneShadow=shadow(scene,shade,1,0,0);
  const gates=Array.from({length:4},(_,i)=>marker(i+1)),poles=Array.from({length:4},pole);
  const feet=Array.from({length:8},(_,i)=>shadow(scene,shade,i<4?.32:.17,0,0));
  const path=track(1503,0x49f5d5,.93,true),gap=track(2,0xff8956,.96,false);
  const nominal=ghost();
  scene.add(...gates.map(g=>g.root),...poles,path,gap,nominal);
  const loc=vector(),target=vector(),tmp=vector();
  const halo=mesh(scene,new T.RingGeometry(.111,.126,36),new T.MeshBasicMaterial({
    color:0x66ffe0,side:T.DoubleSide,transparent:true,opacity:.94,depthTest:false}));
  halo.renderOrder=7;
  let last;
  function pose(d,layout){
    if(layout!==last){
      gates.forEach(({root},i)=>{
        root.position.fromArray(layout.gates,3*i);
        root.quaternion.fromArray(layout.rotations,4*i).normalize();
        const p=poles[i];
        p.position.fromArray(layout.poles,3*i);
        const at=tmp.set(0,0,-root.position.z).applyQuaternion(root.quaternion).add(root.position);
        feet[i].position.set(at.x,at.y,-.019);
        feet[4+i].position.set(p.position.x,p.position.y,-.019);
      });
      last=layout;
    }
    const attr=path.geometry.attributes.position;
    attr.array.set(d.trail);
    attr.array.set(d.pose,d.trail.length);
    attr.needsUpdate=true;path.geometry.setDrawRange(0,d.trail.length/3+1);
    droneShadow.position.set(d.pose[0],d.pose[1],-.019);
    droneShadow.scale.setScalar(.17+.15*Math.max(0,d.pose[2]));
    droneShadow.material.opacity=.25+.65/(1+4*Math.max(0,d.pose[2]));
    const i=model.order[d.count];
    gates.forEach((gate,j)=>gate.active(i===j));
    nominal.visible=gap.visible=i!=null&&!!(d.gates&(1<<i));
    if(nominal.visible){
      nominal.position.fromArray(model.nominal,3*i);
      nominal.quaternion.fromArray(model.rotations,4*i).normalize();
      const attr=gap.geometry.attributes.position;
      attr.array.set(nominal.position.toArray());
      attr.array.set(gates[i].root.position.toArray(),3);attr.needsUpdate=true;
    }
  }
  // Fade only geometry between the chase camera and the body.
  function visibility(camera,state,mode){
    halo.visible=mode==='course';
    if(halo.visible){
      halo.position.fromArray(state.pose);
      halo.quaternion.copy(camera.quaternion);
    }
    target.fromArray(state.pose);
    const ray=tmp.copy(target).sub(camera.position),distance=ray.lengthSq();
    if(distance<1e-8)return;
    gates.forEach(({root,fade})=>{
      loc.copy(root.position).sub(camera.position);
      const t=loc.dot(ray)/distance;
      fade(mode!=='course'&&t>0&&t<.9&&loc.addScaledVector(ray,-t).lengthSq()<.21);
    });
  }
  return {pose,visibility};
}
