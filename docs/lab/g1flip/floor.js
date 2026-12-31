import * as T from '../vendor/three.module.min.js';

// MuJoCo foot spheres mapped to (+Y, +Z, +X) in original geom order.
// The worker supplies the signed-clearance tests via contactMask.
const SOLE=[
  [.025,-.03,-.05],[-.025,-.03,-.05],
  [.030,-.03, .12],[-.030,-.03, .12]
];

function tile(renderer,finish){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const ctx=c.getContext('2d');
  const [base,rules,roughness]={
    studio:['#293635','#74827f',.83],
    stone:['#424546','#82817b',.93],
    polished:['#273a44','#6d8894',.59],
    mat:['#2e4640','#799989',.98]
  }[finish];
  ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
  // One metre cells, 25 cm subdivisions, 5 cm ticks along the axes.
  ctx.fillStyle=rules;
  ctx.globalAlpha=.23;
  for(let i=128;i<512;i+=128){
    ctx.fillRect(i-1,0,2,512);ctx.fillRect(0,i-1,512,2);
  }
  ctx.globalAlpha=.6;
  for(const i of [0,511]){
    ctx.fillRect(i,0,1,512);ctx.fillRect(0,i,512,1);
  }
  ctx.globalAlpha=.85;
  for(let i=1;i<20;i++){
    const len=i%5===0?13:5, px=Math.round(i*512/20)-1;
    ctx.fillRect(px,0,2,len);ctx.fillRect(px,512-len,2,len);
  }
  ctx.fillStyle='#a0b9b4';
  for(const x of [0,507])for(const y of [0,507])ctx.fillRect(x,y,5,5);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(40,40);
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return new T.MeshStandardMaterial({map,roughness,envMapIntensity:.24});
}

function disc(){
  const c=document.createElement('canvas');
  c.width=c.height=96;
  const ctx=c.getContext('2d');
  const ramp=ctx.createRadialGradient(48,48,0,48,48,48);
  for(const [r,alpha] of [[0,.52],[.48,.29],[.54,1],[.64,1],[.67,.5],[1,0]]){
    ramp.addColorStop(r,'rgba(255,255,255,'+alpha+')');
  }
  ctx.fillStyle=ramp;ctx.fillRect(0,0,96,96);
  return new T.MeshBasicMaterial({
    color:0xff9452,map:new T.CanvasTexture(c),transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true
  });
}

export function platform(scene,renderer,bodies,ground){
  const deck=new T.Group();
  deck.rotation.x=-T.MathUtils.degToRad(ground.slope);
  const inverse=deck.quaternion.clone().invert();
  const floor=new T.Mesh(new T.PlaneGeometry(40,40).rotateX(-Math.PI/2),tile(renderer,ground.finish));
  floor.receiveShadow=true;
  deck.add(floor);scene.add(deck);
  scene.background=new T.Color(0x253034);
  scene.fog=new T.FogExp2(scene.background,.133);
  const patch=new T.PlaneGeometry(.083,.083).rotateX(-Math.PI/2);
  const paint=disc();
  const feet=['left','right'].map(side=>bodies.find(b=>b.name===side+'_ankle_roll_link'));
  const marks=Array.from({length:8},()=>{
    const mark=new T.Mesh(patch,paint);
    deck.add(mark);
    return mark;
  });
  return mask=>{
    for(let i=0;i<marks.length;i++){
      const mark=marks[i], foot=feet[i>>2];
      mark.visible=!!(mask&(1<<i));
      if(!mark.visible)continue;
      // Project the *current* contact centre onto the tilted plane.
      mark.position.fromArray(SOLE[i%4]).applyQuaternion(foot.quaternion)
        .add(foot.position).applyQuaternion(inverse);
      mark.position.y=.001;
    }
  };
}
