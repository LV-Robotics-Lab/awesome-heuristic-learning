// Gain locations in the pinned 825-byte JavaScript release. We read its constants
// but never execute network-supplied JavaScript in the showcase.
const {min,max,hypot}=Math;
export function gains(source){
  const p=source.match(/(?:\.\d+|\d+(?:\.\d+)?)/g)?.map(Number);
  if(p?.length!==58||p[39]!==9.81)throw Error('Unexpected Rocket Chairs controller');
  return {
    saturation:p[1],drift:p[6],tilt:p[7],height:p[10],hover:p[12],landing:p[13],
    rise:p[14],curve:p[15],slope:p[16],brake:p[17],slow:p[18],speed:p[19],
    skew:p[20],coast:p[22],look:p[23],buffer:p[26],occupied:p[27],falloff:p[28],
    near:p[30],radius:p[32],avoid:p[33],repel:p[34],margin:p[36],swerve:p[37],
    gravity:p[39],lift:p[40],ceiling:p[41],vertical:p[42],climb:p[43],cosine:p[44],
    steer:p[47],limit:p[49],balance:p[50],thrust:p[53],rate:p[54],yaw:p[56],spin:p[57]
  };
}

// Pad choice retains its previous target until another rocket signals there.
function select(k,free,pose,velocity,sites,g,record){
  if(k>=0&&free[k]){
    record('keep',k);
    return k;
  }
  const [x,y,,w,a,b,c]=pose,[vx,vy]=velocity;
  let best=Infinity,chosen=-2;
  for(let e=0;e<sites.length;e++){
    const [px,py,pz]=sites[e];
    const dx=px-x-g.drift*vx-g.tilt*(b*w+a*c);
    const dy=py-y-g.drift*vy-g.tilt*(b*c-a*w);
    const cost=hypot(dx,dy)-g.height*pz;
    if(free[e]&&cost<best){best=cost;chosen=e}
  }
  record('rank',chosen,best,sites.length);
  return chosen;
}
function approach(site,pose,velocity,g,record){
  const [x,y]=pose,[i,j]=velocity;
  const dx=site?site[0]-x:0,dy=site?site[1]-y:0;
  const distance=hypot(dx,dy);
  const h=site?site[2]+g.landing+min(g.rise,g.curve*distance*distance+
    g.slope*distance-g.brake*(i*i+j*j)):g.hover;
  const scale=max(g.slow,distance/g.speed);
  const u=(dx+g.skew*dy)/scale,v=(dy-g.skew*dx)/scale;
  record(site?'approach':'hover',distance,h,u,v);
  return [h,u,v];
}
function avoid([height,u,v],k,free,pose,velocity,sites,g,record){
  const [x,y,z]=pose;
  const aheadX=g.coast*velocity[0]+g.look*u,aheadY=g.coast*velocity[1]+g.look*v;
  let deflected=0,checked=0;
  for(let e=0;e<sites.length;e++){
    if(k===e)continue;
    checked++;
    const [px,py,pz]=sites[e],dx=x-px,dy=y-py;
    const near=min(hypot(dx+g.near*aheadX,dy+g.near*aheadY),hypot(dx+aheadX,dy+aheadY));
    const floor=pz+g.buffer+g.occupied*(free[e]?0:1)-g.falloff*max(0,near-g.radius);
    const push=min(g.avoid,g.repel*max(0,floor-z-g.margin));
    height=max(height,floor);
    u+=push*(dx+g.swerve*dy);
    v+=push*(dy-g.swerve*dx);
    if(push>0)deflected++;
  }
  record('avoid',height,u,v,checked,deflected);
  return [height,u,v];
}
function motor([h,u,v],pose,velocity,g,record){
  const [,,z,w,a,b,c]=pose,[vx,vy,vz,roll,pitch,yaw]=velocity;
  const clip=(x,limit)=>max(-limit,min(x,limit));
  const up=clip((min(g.ceiling,h)-z)*g.vertical,g.climb);
  const total=(g.gravity+g.lift*(up-vz))/max(g.cosine,1-2*(a*a+b*b));
  const force=max(0,min(g.thrust,total));
  record('throttle',up,force);
  const ex=u-vx,ey=v-vy,amplitude=g.steer/max(1,hypot(ex,ey)/g.limit);
  const tx=amplitude*(ex*w+ey*c)-g.balance*b;
  const ty=amplitude*(ey*w-ex*c)+g.balance*a;
  const norm=w*w+c*c;
  const rx=clip((tx*c-ty*w)/norm-g.rate*roll,g.saturation);
  const ry=clip((tx*w+ty*c)/norm-g.rate*pitch,g.saturation);
  const rz=clip(-g.yaw*yaw,g.spin);
  record('torque',rx,ry,rz);
  return [force,rx,ry,rz];
}
export function steer(k,free,pose,velocity,sites,g,record){
  const target=select(k,free,pose,velocity,sites,g,record);
  const path=approach(sites[target],pose,velocity,g,record);
  const corrected=avoid(path,target,free,pose,velocity,sites,g,record);
  const command=motor(corrected,pose,velocity,g,record);
  return {target,command};
}
