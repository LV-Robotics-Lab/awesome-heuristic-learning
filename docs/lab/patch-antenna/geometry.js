import * as T from '../vendor/three.module.min.js';

const palette=['#244679','#2978b8','#40c4c4','#ffdb8e','#fa7646','#f44122'].map(hex=>new T.Color(hex));
const scaleErr=['#223849','#257eb0','#61e2dc','#ffd582','#fc5f2f'].map(hex=>new T.Color(hex));
const clamp=n=>Math.max(0,Math.min(1,n));
const color=(v,scale=palette)=>{
  const n=clamp(v)*(scale.length-1),i=Math.min(Math.floor(n),scale.length-2);
  return scale[i].clone().lerp(scale[i+1],n-i);
};
const group=root=>{const o=new T.Group();root.add(o);return o};
const vec=(...args)=>new T.Vector3(...args);
export function release(root){
  root.traverse(node=>{node.geometry?.dispose(); node.material?.dispose();if(node.isInstancedMesh)node.dispose()});
  root.clear();
}
export function lights(root){
  root.add(new T.HemisphereLight(0xfff6e5,0xbfdbeb,1.8));
  for(const [x,y,z,intensity,hex] of [[-1,-3,5,2.05,0xfff3df],[2,3,1,1.85,0xc1e8ff],[0,1,-2,.9,0xd9e3ff]]){
    const light=new T.DirectionalLight(hex,intensity);
    light.position.set(x,y,z);root.add(light);
  }
}
function cube(root,x,y,z,dx,dy,dz,hex,metalness=.12){
  const mat=new T.MeshStandardMaterial({color:hex,metalness,roughness:.5});
  const mesh=new T.Mesh(new T.BoxGeometry(dx,dy,dz),mat);
  mesh.position.set(x,y,z);root.add(mesh);
  return mesh;
}
function segments(root,points,hex,opacity=1){
  const obj=new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color:hex,opacity,transparent:opacity<1}));
  root.add(obj);return obj;
}
// Shared cell geometry keeps the detailed 64 × 64 board inexpensive on mobile.
function boxes(root,count,lit=false){
  const mat=lit?new T.MeshStandardMaterial({roughness:.42,metalness:.49}):new T.MeshBasicMaterial();
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),mat,count);
  mesh.frustumCulled=false;mesh.count=0;root.add(mesh);
  const m=new T.Matrix4();
  const add=(x,y,z,w,d,h,c,angle=0)=>{
    m.makeRotationZ(angle).scale(vec(w,d,h)).setPosition(x,y,z);
    mesh.setMatrixAt(mesh.count,m);mesh.setColorAt(mesh.count++,c);
  };
  add.mesh=mesh;return add;
}
function circle(root,z,r,hex){
  const points=Array.from({length:72},(_,i)=>vec(Math.cos(i*Math.PI/36)*r,Math.sin(i*Math.PI/36)*r,z));
  root.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:hex})));
}
export function board(root){
  // Coordinates are in millimetres. The metal has visual thickness only.
  const carrier=group(root),face=group(root),ground=group(root);
  const front=group(face),guide=group(root);
  let bars,metal,indices;
  const probe=new T.Raycaster();
  const ring=group(face);ring.visible=false;
  circle(ring,0,1.3,0xfff7a8);circle(ring,0,1.45,0x0d2022);
  ring.children.forEach(o=>{o.material.depthTest=false;o.material.transparent=true;o.renderOrder=8});
  const sheet=cube(carrier,0,0,-.762,64,64,1.524,0x126053,.04);
  const rim=new T.EdgesGeometry(sheet.geometry);
  const outline=new T.LineSegments(rim,new T.LineBasicMaterial({color:0x79d6bb,opacity:.62,transparent:true}));
  outline.position.copy(sheet.position);carrier.add(outline);
  cube(ground,0,0,-1.63,64,64,.17,0xc47939,.61);
  const ticks=[];
  for(let k=-30;k<=30;k+=2){
    const length=k%10?.5:1.24;
    ticks.push(vec(k,-31.6,.025),vec(k,-31.6+length,.025),vec(-31.6,k,.025),vec(-31.6+length,k,.025));
  }
  segments(carrier,ticks,0xa7dfd2,.53);
  const feed=new T.Line(new T.BufferGeometry().setFromPoints([vec(0,0,-16),vec(0,0,16)]),
    new T.LineDashedMaterial({color:0xffe799,dashSize:1.1,gapSize:.72,depthTest:false,transparent:true}));
  feed.computeLineDistances();feed.renderOrder=4;guide.add(feed);
  circle(face,.27,1.26,0xfffbd7);circle(face,.29,.65,0x251a10);
  circle(ground,-1.51,1.26,0xfffbd7);circle(carrier,.02,1.26,0xfffbd7);
  // H9's sample angle is (i+1/2)π/32. The last sample radius is 44 mm.
  function rays(d){
    if(d.rays){
      const mark=boxes(front,44*64);
      d.rays.forEach((u,j)=>{
        if(!u)return;
        const a=(j%64+.5)*Math.PI/32,r=1+Math.floor(j/64);
        mark(r*Math.cos(a),r*Math.sin(a),.36,.56,.56,.22,color(u/255),a);
      });
    }else if(d.echo){
      const line=boxes(front,64);
      d.echo.forEach((u,j)=>{
        if(!u)return;
        const a=(j+.5)*Math.PI/32,r=30*u/255;
        line(r/2*Math.cos(a),r/2*Math.sin(a),.39,r,.45,.23,color(u/255),a);
      });
    }
  }
  function nodes(d){
    const marker=boxes(front,d.nodes.length+d.interior.length);
    const edge=new T.Color(0xfff6d9),inside=new T.Color(0x69dcd7);
    for(const p of d.nodes)marker(p%65-32,Math.floor(p/65)-32,.45,.74,.74,.5,edge);
    d.interior.forEach((p,i)=>{
      const t=d.inner?d.inner[i]/255:0,h=.25+t*13;
      marker(p%65-32,Math.floor(p/65)-32,.23+h/2,.65,.65,h,d.inner?color(t):inside);
    });
  }
  function edges(d){
    // Exterior midpoint coordinates are doubled in schur() to keep integers.
    const [x2,y2,nx,ny]=d.edges;
    const stroke=boxes(front,x2.length),normal=new T.Color(0x8cf4e7);
    bars=stroke.mesh;
    x2.forEach((x,i)=>{
      const y=y2[i]/2,u=nx[i],v=ny[i];
      if(d.volts){
        const t=d.volts[i]/255,h=.33+12*t;
        stroke(x/2,y,.26+h/2,u?.7:.96,u?.96:.7,h,color(t));
      }else{
        stroke(x/2+.87*u,y+.87*v,.49,u?1.73:.33,u?.33:1.73,.34,normal);
      }
    });
  }
  let prev=[];
  return {
    decorate(mask,d){
      const next=[mask,d.rays,d.echo,d.nodes,d.inner,d.edges,d.pixels,d.volts];
      if(next.every((v,i)=>prev[i]===v))return;
      prev=next;
      release(front);bars=null;ring.visible=false;indices=[];
      const copper=boxes(front,4096,!d.pixels),untinted=new T.Color(0xe6a44d);
      metal=copper.mesh;
      const base=d.nodes||d.rays||d.echo?new T.Color(0x775038):untinted;
      mask.forEach((v,p)=>{
        if(!v)return;
        indices.push(p);copper(p%64-31.5,Math.floor(p/64)-31.5,.11,1,1,.22,d.pixels?color(d.pixels[p]/255):base);
      });
      if(d.rays||d.echo)rays(d);
      if(d.nodes)nodes(d);
      if(d.edges)edges(d);
    },
    clear(){ring.visible=false},
    pick(camera,x,y){
      probe.setFromCamera({x,y},camera);
      const hit=probe.intersectObjects(bars?[bars,metal]:[metal],false)[0];
      if(!hit)return;
      const edge=hit.object===bars,k=edge?hit.instanceId:indices[hit.instanceId];
      ring.position.copy(face.worldToLocal(hit.point.clone()));
      ring.visible=true;
      return {edge,k};
    },
    layers(explode){
      guide.visible=explode;
      ground.position.z=explode?-14:0;
      face.position.z=explode?14:0;
    }
  };
}


const angular=Array.from({length:456},(_,k)=>{
  const th=Math.floor(k/24)*Math.PI/18,ph=k%24*Math.PI/12;
  return vec(Math.sin(th)*Math.cos(ph),Math.sin(th)*Math.sin(ph),Math.cos(th));
});
const faces=[],wire=[];
for(let i=0;i<19;i++)for(let j=0;j<24;j++){
  const k=24*i+j,q=24*i+(j+1)%24;
  if(i>0&&i<18)wire.push(k,q);
  if(i<18){
    wire.push(k,k+24);
    if(i>0)faces.push(k,k+24,q);
    if(i<17)faces.push(q,k+24,q+24);
  }
}
const pointsOf=power=>angular.map((n,k)=>n.clone().multiplyScalar(Math.sqrt(Math.max(power[k],0))));
export function radiation(root){
  const lines=[],base=group(root),bow=group(root),pointer=group(root);
  for(let i=0;i<3;i++){
    lines.push(vec(0,0,0).setComponent(i,-1),vec(0,0,0).setComponent(i,1.045));
    for(const radius of [.5,1]){
      const ring=group(base);
      ring.rotation.set(i===1?Math.PI/2:0,i===2?Math.PI/2:0,0);
      circle(ring,0,radius,0x455653);
      const m=ring.children[0].material;m.opacity=.45;m.transparent=true;m.depthWrite=false;
    }
  }
  segments(base,lines,0xa4bdb5,.55);
  let body,surface,reference;
  const raycaster=new T.Raycaster();
  function stroke(points,hex,opacity,depth,order){
    const g=new T.BufferGeometry().setFromPoints(points);
    g.setIndex(wire);
    const mat=new T.LineBasicMaterial({color:hex,transparent:true,opacity,depthTest:depth,depthWrite:false});
    const net=new T.LineSegments(g,mat);net.renderOrder=order;bow.add(net);
  }
  function dot(pos,radius,hex,order){
    const ball=new T.Mesh(new T.SphereGeometry(radius,12,9),new T.MeshBasicMaterial({
      color:hex,transparent:true,depthTest:false,depthWrite:false}));
    ball.position.copy(pos);ball.renderOrder=order;pointer.add(ball);
  }
  return {
    mesh(d,mode){
      release(bow);
      const field=mode==='ref'&&d.ref?d.ref:d.pred;
      const error=mode==='error'&&d.diff;
      surface=pointsOf(field);reference=mode==='both'&&d.ref?pointsOf(d.ref):null;
      const geo=new T.BufferGeometry().setFromPoints(surface);
      geo.setIndex(faces);
      const values=new Float32Array(456*3);
      field.forEach((v,k)=>(error?color(Math.abs(d.diff[k])/.2,scaleErr):color(v)).toArray(values,3*k));
      geo.setAttribute('color',new T.BufferAttribute(values,3));
      const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,
        polygonOffsetFactor:1,polygonOffsetUnits:1});
      body=new T.Mesh(geo,mat);bow.add(body);
      stroke(surface,0x071632,reference?.17:.28,true,1);
      if(reference){
        // A dim second pass keeps the reference visible where prediction is larger.
        stroke(reference,0xf7fff4,.25,false,2);
        stroke(reference,0xfffef6,.78,true,3);
      }
    },
    probe(k,mode){
      release(pointer);
      const end=surface[k],tip=angular[k].clone().multiplyScalar(1.05);
      const points=segments(pointer,[end,tip],0xfff2ae,.84);
      points.material.depthTest=false;points.renderOrder=5;
      dot(end,.041,0x081019,6);dot(end,.024,0xfff8d6,7);
      if(mode==='both'&&reference&&reference[k].distanceTo(end)>.05){
        const link=segments(pointer,[end,reference[k]],0xfdf4cb,.84);
        link.material.depthTest=false;link.renderOrder=5;
        dot(reference[k],.021,0xffffff,7);
      }
    },
    pick(camera,x,y){
      if(!body)return;
      raycaster.setFromCamera({x,y},camera);
      const hit=raycaster.intersectObject(body,false)[0];
      if(!hit)return;
      const {a,b,c}=hit.face;
      return [a,b,c].sort((u,v)=>surface[u].distanceToSquared(hit.point)-surface[v].distanceToSquared(hit.point))[0];
    }
  };
}
