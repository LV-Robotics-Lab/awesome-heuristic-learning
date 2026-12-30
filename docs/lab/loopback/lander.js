import {arrow,beam,box,clamp,dashed,disk,frame,grain,jet,line,linear,mint,orange,path,peer,sample,text,trail,withPose} from './draw.js';

function layout(w,h){
  const scale=clamp(Math.min(h/306,w/408),.63,1.38),pad=h-22;
  const base=pad-28*scale,top=39+34*scale;
  const dx=Math.min((w/2-26*scale)/1.95,(base-top)/1.48),dy=(base-top)/2.5;
  return {pad,scale,base,project:([x,y])=>[w/2+x*dx,base-y*dy]};
}

function hills(g,w,h,level,depth,ratio,palette){
  const ridge=i=>level-depth*(.16+grain(300*ratio+i)*.58+.4*Math.sin(i*.9+ratio));
  const count=Math.ceil(w/(20+ratio*4));
  const points=Array.from({length:count+1},(_,i)=>[w*i/count,ridge(i)]);
  path(g,[...points,[w,h],[0,h]],linear(g,0,level-depth,0,h,palette[0],palette[1]));
  for(let i=0;i<count;i++){
    const a=points[i],b=points[i+1];
    const feet=[a[0]+depth*.42,Math.max(a[1],b[1])+depth*(.5+grain(i))];
    path(g,[a,b,feet],a[1]<b[1]?palette[2]:palette[3]);
  }
}

function antenna(g,x,y,s){
  withPose(g,x,y,0,s,()=>{
    const metal='#483c40',gold='#d39975';
    box(g,-17,-6,34,7,2,metal);
    for(const k of [-1,1]){
      line(g,6*k,-5,k,-44,metal,2);
      line(g,k*6,-5,k*6,0,gold,1);
    }
    for(let j=0;j<5;j++)line(g,(5-j*.85)*(-1)**j,-9-j*7,(-1)**(j+1)*(4-j*.85),-15-j*7,metal);
    line(g,0,-43,0,-52,'#312f3c',1.5);
    box(g,-5,-28,11,5,1,metal);
    disk(g,0,-53,1.7,1.7,'#ffaf6e');
    beam(g,0,-53,6,'#ff7747');
    path(g,[[-7,-41],[-13,-27,2,-32]],'#4d3b3d',gold,.8);
    line(g,-7,-31,-5,-37,metal,1);
  });
}

export function landBackground(g,w,h){
  const {pad:y,scale}=layout(w,h);
  g.fillStyle=linear(g,0,0,0,h,'#101d35','#253b56','#626380','#dd8d73','#f6b86d');
  g.fillRect(0,0,w,h);
  for(let i=1;i<125;i++){
    const x=grain(i)*w,cy=grain(i+181)*h*.62,r=.22+grain(i+421)*.73;
    disk(g,x,cy,r,r,i%7===0?'#ffd8b1b3':'#d6eaffa3');
  }
  const sunX=w*.173,sunY=h*.55,sunR=Math.min(w*.059,h*.103);
  beam(g,sunX,sunY,sunR*3.8,'#ef8d68be');
  disk(g,sunX,sunY,sunR,sunR,linear(g,0,sunY-sunR,0,sunY+sunR,'#ffefc9','#ffca94','#e99779'));
  for(let i=0;i<13;i++){
    const u=grain(i+92)*w,v=(.50+.26*grain(i+928))*h;
    g.fillStyle=linear(g,u-65,v,u+65,v,'#ffe1be00','#ffe1be40','#ffe1be00');
    g.fillRect(u-65,v,130,1+grain(i+10)*2);
  }
  hills(g,w,h,h*.78,h*.18,1,['#946471','#885561','#feaa6731','#583f5549']);
  hills(g,w,h,h*.85,h*.168,2,['#694b58','#714c55','#f39f7343','#312f4938']);
  hills(g,w,h,h*.89,h*.127,3,['#483a4a','#2a2c40','#b5725047','#22273469']);
  antenna(g,w*.88,y-2,scale*.88);
  g.fillStyle=linear(g,0,y-8,0,h,'#604547','#302e3c','#242537');
  g.fillRect(0,y-7,w,h-y+7);
  for(let i=0;i<110;i++){
    const u=grain(i+69)*w,v=y-6+grain(i+768)*(h-y+6),r=grain(i+76);
    disk(g,u,v,r*4+.1,r*.85+.1,i%3?'#28263896':'#faab7959');
  }
  withPose(g,w/2,y,0,scale,()=>{
    path(g,[[-56,5],[-51,0],[51,0],[56,5]],'#211f29','#734f4b');
    box(g,-48,0,96,5,1,'#171e2c','#82747a');
    line(g,-42,0,42,0,'#fedab6',2);
    for(const i of [-1,1]){
      box(g,i*51-2,-6,4,9,1,'#473a40','#ecac73');
      beam(g,i*51,-6,13,'#ff934a');
      disk(g,i*51,-6,2.2,1.7,'#fffad9');
      line(g,i*19,1.4,i*37,1.4,mint,1.6);
    }
    for(let k=-5;k<=5;k++)line(g,k*7-1,5,k*7+1,2,'#ffc772',1.5);
  });
}

const hull=[[0,-31],[6,-26,11,-16,11,-5],[11,11],[7.5,17],[-7.5,17],[-11,11],[-11,-5],[-11,-18,-6,-26,0,-31]];
const fin=[[8,0],[17,11],[18,21],[9,17]];
function rocket(g,s,x,y,k,ghost){
  withPose(g,x,y,s.theta,k,()=>{
    if(ghost){
      g.globalAlpha=.88;
      path(g,hull,'#7bdbea3a',peer,1.4);
      disk(g,0,-7,5,5,null,peer,1);
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        path(g,fin,'#80e1f12b',peer,1);
        path(g,[[11,14],[16,27],[20,27]],null,peer,1.6);
        g.restore();
      }
      box(g,-5,17,10,4,1,null,peer);
      return;
    }
    const metal=linear(g,-11,0,11,0,'#9babbc','#f1f2e6','#f6ede2','#96a7ba','#536783');
    const red=linear(g,-11,0,11,0,'#bb481e','#ffad5f','#ff6b31','#df481d','#9a3a23');
    const dark='#263142';
    if(s.eff_thrust>0){
      // The simulator models force and torque separately, with no fuel tank.
      const burn=s.eff_thrust/.135;
      jet(g,0,20,5.8,36*burn);
    }
    const torque=s.trq??0;
    if(Math.abs(torque)>.035){
      const sign=Math.sign(torque);
      withPose(g,-sign*10,-1,sign*Math.PI/2,1,()=>jet(g,0,1,2.4,Math.abs(torque)*14,'#7aceff'));
    }
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      path(g,fin,red,dark,1.3);
      path(g,[[7,8],[14,14],[16,21],[9,17]],'#b654364f');
      line(g,10,13,16.5,27,dark,3.8);
      line(g,10,13,16.5,27,'#c7cbd1',1.8);
      disk(g,14.5,21.5,2.1,2.1,dark,'#8796a8',.7);
      box(g,12,26,10,2.5,.7,'#273442','#bbc1bc');
      g.restore();
    }
    path(g,[[-5,16],[-7,21],[7,21],[5,16]],linear(g,-6,0,6,0,'#4a4e60','#ccd4d2','#555c75'),dark);
    line(g,-5,20.5,5,20.5,s.eff_thrust>0?'#ffbf61':'#556373',1.8);
    path(g,hull,metal,dark,1.3);
    path(g,[[0,-31],[5,-27,8,-21],[1,-19,-8,-21],[-5,-27,0,-31]],red,dark,.7);
    box(g,-11,5,22,5,0,red);
    line(g,-9,12,9,12,'#526178',.8);
    for(const i of [-1,1]){
      box(g,i*10-1.5,-2,3,4,1,'#485568');
      disk(g,i*8,2,1,1,i===1?mint:'#f6533b');
    }
    disk(g,0,-7,6.4,6.4,'#4f5e6e','#eff7fa',1);
    disk(g,0,-7,4.85,4.85,linear(g,-3,-12,3,-3,'#a8f7ff','#4789b7','#162441'),dark,.9);
    line(g,-2.8,-8.4,-.8,-10,'#dffaff',1.2);
    line(g,-7.3,-15,-7.3,-11,'#fffdeb',1.5);
  });
}

function wind(g,w,h,s,t){
  if(s.wind==null)return;
  const f=s.wind/.028,d=Math.sign(f);
  const x=.79*w,y=.38*h;
  if(Math.abs(f)>.015){
    for(const dy of [-8,0,8]){
      const u=f*w*(dy===0?.14:.091);
      arrow(g,x-u*.5+(dy===0?0:dy*.7),y+dy,u,0,dy===0?'#d1effcbe':'#d1effc65',1.2);
    }
  }
  if(w>=380){
    const speed=Math.abs(s.wind).toFixed(3);
    text(g,t('Wind ','风 ')+(speed==='0.000'?'':d>0?'→ ':'← ')+speed,x,y+23,'#e7f4ff','center',10.5);
  }
}

export function land(g,w,h,task,t){
  const {pad,scale:k,project}=layout(w,h),{state:a,other:b}=task.event;
  const [x,y]=project([a.x_pos,a.y_alt]),[u,v]=project([b.x_pos,b.y_alt]);
  wind(g,w,h,a,t);
  if(a.target_y!=null){
    const [cx,cy]=project([0,a.target_y]);
    dashed(g,[3,5],()=>line(g,cx,cy,cx,pad-3,mint+'ad',1));
    frame(g,cx,cy,18*k,10*k,mint,1.3);
    disk(g,cx,cy,1.8*k,1.8*k,mint);
  }
  disk(g,x,pad+3,19*k,2.4*k,'#1818297d');
  trail(g,task.peerPath.map(project),peer+'c9',true);
  trail(g,task.path.map(project),orange+'df');
  rocket(g,b,u,v,k,true);
  rocket(g,a,x,y,k,false);
  sample(g,task.observation,project);
}
