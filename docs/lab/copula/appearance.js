// Display-only geometry adapted from Copula Lab's experiments/letters/src/view.js.
// The 20 original PiPER parts share the same local axes as each live body.
import * as T from '../vendor/three.module.min.js';
import {mat,mesh,box,paint,decal,contactShadow,letterGeometry} from './shapes.js';
import {cup,marker,cube} from './objects.js';
import letters from './letters.js';
const metals=[0xe9eff5,0xffffff,0x939fae,0x1b212a,0x303743,0xffffff,0x2359ee,0x0d1523,0x859ecf];

function robots(raw,nodes,fine,bud,solve){
  const meta=new DataView(raw);
  for(let offset=0;offset<raw.byteLength;){
    const [link,id,n,k]=[0,4,8,12].map(i=>meta.getUint32(offset+i,true));
    offset+=16;
    const xyz=new Int16Array(raw,offset,n*3);
    offset+=n*6;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(xyz,v=>v*1e-5),3));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(raw,offset,k),1));
    offset+=k*2;
    geo.computeVertexNormals();
    const finish=mat(metals[id],{roughness:.39,metalness:.27});
    for(const index of [link,link+9]){
      const part=mesh(nodes[index],geo,finish);
      if(solve&&link>=8){
        // The solve cell changes the normal PiPER fingertips to 11 mm
        // pads. Preserve the original fingers above the smaller pads.
        const sign=link===8?-1:1;
        part.scale.set(.39,.85,.70);
        part.position.set(0,sign*.009,-.008);
        box(nodes[index],0x1d1f23,[.011,.011,.007],[0,sign*.00703,-.0035],.0007);
        continue;
      }
      if(link<8||!fine)continue;
      const sign=link===8?-1:1,span=bud?.009:.013,depth=bud?.0035:.005;
      part.scale.set(span/.026,.93,bud?.53:.8);
      part.position.set(0,sign*.00463,bud?-.00075:-.001);
      box(nodes[index],0x191a1c,[span,.023,depth],[0,sign*.0115,-depth/2],.0005);
    }
  }
}

function worktable(parent,{bases,task}){
  const glyphs=task==='jepa'||task==='disturb';
  const shade=task==='pods'?0x26518b:glyphs?0xd3cdc1:0x45586d;
  const top=box(parent,mat(shade,{roughness:.89,metalness:.02}),[1.56,.9,.05],[0,0,-.025],.01);
  top.castShadow=false;
  for(const [x,y,h] of bases){
    const disk=(radius,height,z,tint)=>{
      const part=mesh(parent,new T.CylinderGeometry(radius,radius,height,64),tint,x,y,z);
      part.rotation.x=Math.PI/2;
    };
    if(h){
      disk(.061,h,h/2,0x38424a);
      disk(.0614,.003,h-.006,0x7b878e);
    }
    contactShadow(parent,x,y,.21,.21);
  }
}
function arrange(parent,nodes,goals){
  for(let i=0;i<4;i++){
    const outlines=letters.outlines['JEPA'[i]],color=letters.colors[i];
    mesh(nodes[i+19],letterGeometry(outlines),mat(color,{roughness:.47,metalness:.015}));
    const guide=paint(384,384,(ctx,w,h)=>{
      ctx.translate(w/2,h/2);ctx.scale(4,-4);
      ctx.beginPath();
      for(const ring of outlines){
        ctx.moveTo(...ring[0]);
        for(const xy of ring.slice(1))ctx.lineTo(...xy);
        ctx.closePath();
      }
      ctx.fillStyle=color+'20';ctx.fill('evenodd');
      ctx.strokeStyle=color+'ab';ctx.lineWidth=1.0;ctx.stroke();
    });
    const [x,y]=goals[i];
    decal(parent,.096,.096,guide,x,y,.00018);
  }
}

function arrangeStrokes(parent,nodes,goals,parts){
  parts.forEach(({color,bars},i)=>{
    for(const {size,pos,yaw} of bars)
      box(nodes[i+19],color,size,pos,.00045).rotation.z=yaw;
    const guide=paint(384,384,(ctx,w,h)=>{
      ctx.translate(w/2,h/2);ctx.scale(4000,-4000);
      ctx.fillStyle=color+'36';ctx.strokeStyle=color+'b4';ctx.lineWidth=.00052;
      for(const {size:[l,b],pos:[x,y],yaw} of bars){
        ctx.save();ctx.translate(x,y);ctx.rotate(yaw);
        ctx.fillRect(-l/2,-b/2,l,b);ctx.strokeRect(-l/2,-b/2,l,b);
        ctx.restore();
      }
    });
    const [x,y]=goals[i];
    decal(parent,.096,.096,guide,x,y,.00018);
  });
}

export async function appearance({arms,bases,task,goals,hinged,letters:parts},nodes){
  const parent=nodes[0];
  const bud=task==='pods',blocks=task==='jepa'||task==='disturb';
  worktable(parent,{bases,task});
  robots(arms,nodes,blocks||bud,bud,task==='shuffle');
  const a=nodes[19],b=nodes[20];
  if(task==='shuffle'){
    const {puzzle}=await import('./six-face.js');
    return puzzle(a);
  }
  if(blocks&&parts)arrangeStrokes(parent,nodes,goals,parts);
  else if(blocks)arrange(parent,nodes,goals);
  else if(task==='marker'){
    marker(a,'#193d9a');marker(b,'#cd221e');cup(nodes[21]);
  }else if(bud){
    const {chargingCase}=await import('./airpods.js');
    const shadow=chargingCase(a,b,parent,hinged?nodes[21]:null);
    const [x,y,z]=goals[0];
    return pos=>{
      shadow.position.set(pos[57],pos[58],.0001);
      shadow.material.opacity=Math.max(0,1-(pos[59]-.008)/.022);
      const distance=Math.hypot(pos[57]-x,pos[58]-y,pos[59]-z);
      shadow.userData.seating.value=1-T.MathUtils.smoothstep(distance,.004,.024);
    };
  }else cube(parent,a,b);
  return null;
}
